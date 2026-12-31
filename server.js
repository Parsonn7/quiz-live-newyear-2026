const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const rooms = new Map();
const fallback = [
  {category:'Новогодние традиции', value:100, question:'Какой фрукт чаще всего ассоциируют с запахом Нового года в России?', answers:['Мандарин','Персик','Арбуз','Лимон'], correct:0},
  {category:'Зимняя наука', value:100, question:'Почему снег кажется белым?', answers:['Он светится','Свет рассеивается в ледяных кристалликах','В нём есть соль','Так его окрашивает воздух'], correct:1},
  {category:'Новогодние традиции', value:200, question:'В какой стране на Новый год принято съедать 12 виноградин под бой часов?', answers:['Испания','Норвегия','Канада','Греция'], correct:0},
  {category:'Зимняя наука', value:200, question:'При какой температуре по шкале Цельсия замерзает чистая вода?', answers:['0 °C','-10 °C','10 °C','32 °C'], correct:0},
  {category:'Музыка и кино', value:300, question:'Кто исполнил песню «Last Christmas»?', answers:['ABBA','Wham!','Queen','Coldplay'], correct:1},
  {category:'Истории и легенды', value:300, question:'Как зовут оленя с красным носом из рождественской истории?', answers:['Рудольф','Олаф','Бэмби','Фрэнк'], correct:0},
  {category:'Новогодние традиции', value:400, question:'В какой стране Новый год встречают с разбиванием тарелок у дверей друзей?', answers:['Дания','Италия','Мексика','Корея'], correct:0},
  {category:'Зимняя наука', value:400, question:'Сколько концов обычно имеет снежинка?', answers:['4','5','6','8'], correct:2},
  {category:'Истории и легенды', value:500, question:'Какой древнеримский бог дал название январю?', answers:['Янус','Марс','Сатурн','Нептун'], correct:0},
  {category:'Музыка и кино', value:500, question:'Как называется балет Чайковского, который часто смотрят зимой?', answers:['Щелкунчик','Лебединое озеро','Спящая красавица','Иоланта'], correct:0}
];
function room(id){ if(!rooms.has(id)) rooms.set(id,{players:new Map(),question:null,used:[],started:false}); return rooms.get(id); }
function broadcast(id, message){ const r=rooms.get(id); if(!r)return; const data=JSON.stringify(message); r.players.forEach(p=>{if(p.ws.readyState===WebSocket.OPEN)p.ws.send(data)}); }
function snapshot(id){ const r=room(id); return {type:'state',room:id,started:r.started,question:r.question,players:[...r.players.values()].map(({ws,...p})=>p)}; }
async function generateQuestion(category='Разное', value=300){
  const key=process.env.OPENAI_API_KEY;
  if(!key) return fallback.find(x=>x.category===category&&x.value===value)||fallback[Math.floor(Math.random()*fallback.length)];
  const endpoint=process.env.OPENAI_BASE_URL||'https://api.openai.com/v1/chat/completions';
  const body={model:process.env.OPENAI_MODEL||'gpt-4o-mini',temperature:.8,response_format:{type:'json_object'},messages:[{role:'system',content:'Ты весёлый ведущий русскоязычной новогодней викторины для компании друзей. Отвечай только JSON с полями category, value, question, answers (массив из 4 строк), correct (индекс 0-3), host_line, fact. Придумывай интересные проверяемые вопросы о зиме, праздниках, новогодних традициях разных стран, музыке, кино, забавных научных фактах и истории. Вопрос должен быть понятным, не скучным и подходить по сложности к стоимости. Не используй спорные или непроверяемые утверждения. В fact дай короткое удивительное пояснение после ответа.'},{role:'user',content:`Сгенерируй весёлый новогодний вопрос категории ${category} стоимостью ${value} баллов. Добавь шутливую реплику ведущего и короткий интересный факт.`}]};
  const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!response.ok) throw new Error(`AI API ${response.status}`);
  const json=await response.json(); return JSON.parse(json.choices[0].message.content);
}
const server=http.createServer(async(req,res)=>{
  if(req.url.startsWith('/api/question')&&req.method==='POST'){
    let raw=''; req.on('data',d=>raw+=d); req.on('end',async()=>{try{const input=JSON.parse(raw||'{}');const q=await generateQuestion(input.category,input.value);res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});res.end(JSON.stringify(q));}catch(e){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Не удалось получить вопрос от ИИ',fallback:fallback[0]}));}});return;
  }
  let file=path.join(ROOT,req.url==='/'?'index.html':req.url.replace(/^\//,'')); if(!file.startsWith(ROOT)||!fs.existsSync(file)){res.writeHead(404);return res.end('Not found');}
  const ext=path.extname(file);const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json'}[ext]||'application/octet-stream';res.writeHead(200,{'Content-Type':type});fs.createReadStream(file).pipe(res);
});
const wss=new WebSocket.Server({server});
wss.on('connection',ws=>{let roomId=null;ws.on('message',async raw=>{try{const msg=JSON.parse(raw);roomId=(msg.room||roomId||'QZ4821').toUpperCase();const r=room(roomId);
  if(msg.type==='join'){const id=crypto.randomUUID();ws.playerId=id;r.players.set(id,{id,name:String(msg.name||'Игрок').slice(0,20),score:0,emoji:msg.emoji||'🎄',ws});ws.send(JSON.stringify({type:'joined',id,room:roomId}));broadcast(roomId,snapshot(roomId));}
  if(msg.type==='start'){r.started=true;broadcast(roomId,snapshot(roomId));}
  if(msg.type==='select'){broadcast(roomId,{type:'selection',value:msg.value,by:ws.playerId});}
  if(msg.type==='new_question'){const q=await generateQuestion(msg.category,msg.value);r.question=q;broadcast(roomId,{type:'question',question:q});}
  if(msg.type==='answer'){const p=r.players.get(ws.playerId);if(p){if(msg.correct)p.score+=Number(msg.value||0);broadcast(roomId,snapshot(roomId));}}
 }catch(e){ws.send(JSON.stringify({type:'error',message:'Ошибка сообщения'}));}});ws.on('close',()=>{if(roomId&&rooms.has(roomId)){rooms.get(roomId).players.delete(ws.playerId);broadcast(roomId,snapshot(roomId));}});});
server.listen(PORT,()=>console.log(`Quiz Live: http://localhost:${PORT}`));
