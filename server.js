const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const rooms = new Map();
const fallback = [
  {category:'Еда и тело', value:100, question:'Почему банан можно назвать слегка радиоактивным?', answers:['В нём есть калий-40','Он хранится рядом с микроволновкой','В нём есть уран','Потому что он светится в темноте'], correct:0, fact:'В бананах есть природный изотоп калия-40. Чтобы получить опасную дозу только бананами, пришлось бы съесть десятки миллионов штук.'},
  {category:'Животные WTF', value:100, question:'Какое животное оставляет помёт в форме кубиков?', answers:['Вомбат','Пингвин','Енот','Капибара'], correct:0, fact:'Вомбаты формируют кубики кишечником. Так помёт не скатывается с камней и помогает помечать территорию.'},
  {category:'Правда или миф', value:100, question:'Что из этого правда?', answers:['У осьминога три сердца','У акулы пять желудков','У пингвина есть колени назад','У котов нет ключиц'], correct:0, fact:'Два сердца качают кровь к жабрам, третье — по остальному телу.'},
  {category:'Еда и тело', value:200, question:'Какой продукт может храниться почти вечно, если его не разбавлять водой?', answers:['Мёд','Йогурт','Хлеб','Сливочное масло'], correct:0, fact:'В мёде мало воды и кислая среда, поэтому бактериям там очень неуютно.'},
  {category:'Животные WTF', value:200, question:'Кто может спать, держась за лапу соседа, чтобы не уплыть?', answers:['Морские выдры','Дельфины','Моржи','Пингвины'], correct:0, fact:'Морские выдры иногда держатся лапками во сне. Романтика, которая ещё и работает.'},
  {category:'История наоборот', value:200, question:'Что было раньше?', answers:['Университет в Оксфорде','Империя ацтеков','Печатный станок Гутенберга','Телескоп Галилея'], correct:0, fact:'Преподавание в Оксфорде началось примерно в 1096 году. Ацтекская империя возникла много позже.'},
  {category:'Космос и планета', value:300, question:'На какой планете один оборот вокруг своей оси длится дольше, чем год?', answers:['Венера','Марс','Юпитер','Меркурий'], correct:0, fact:'Венера вращается очень медленно: её день длится около 243 земных дней, а год — около 225.'},
  {category:'Правда или миф', value:300, question:'Какой предмет в Японии действительно выращивают в форме куба?', answers:['Арбуз','Суши','Мандарин','Онигири'], correct:0, fact:'Квадратные арбузы растут в прозрачных коробах. Они удобны для хранения, но стоят дороже обычных.'},
  {category:'Животные WTF', value:300, question:'Какое животное умеет дышать через заднюю часть тела?', answers:['Некоторые пресноводные черепахи','Жираф','Ленивец','Краб'], correct:0, fact:'Некоторые черепахи получают часть кислорода через специальные участки кожи возле хвоста. Природа не стесняется экспериментов.'},
  {category:'Еда и тело', value:400, question:'Почему после острой еды молоко обычно помогает лучше воды?', answers:['Жир связывает капсаицин','Молоко холоднее','В воде нет сахара','Молоко выключает рецепторы языка'], correct:0, fact:'Капсаицин лучше растворяется в жире, чем в воде, поэтому молочные продукты смывают жжение эффективнее.'},
  {category:'История наоборот', value:400, question:'Клеопатра жила ближе по времени к чему?', answers:['Высадке человека на Луну','Появлению динозавров','Изобретению колеса','Первому интернету'], correct:0, fact:'Клеопатра жила примерно за 2000 лет до нас. Египетские пирамиды были построены примерно за 2500 лет до неё.'},
  {category:'Космос и планета', value:400, question:'Что может весить сотни тонн, хотя выглядит лёгким и пушистым?', answers:['Облако','Радуга','Туман над рекой','Солнечный зайчик'], correct:0, fact:'Большое кучевое облако может содержать сотни тонн воды, просто она распределена по огромному объёму.'},
  {category:'Правда или миф', value:500, question:'Какой факт настоящий?', answers:['Акулы старше деревьев','Золото делают из янтаря','Голуби видят только чёрно-белое','У Луны есть атмосфера как у Земли'], correct:0, fact:'Акулы появились примерно 400 миллионов лет назад, а первые деревья — около 385 миллионов лет назад.'},
  {category:'Космос и планета', value:500, question:'Почему Эйфелева башня летом становится выше?', answers:['Металл расширяется от тепла','Её поднимают домкраты','Она впитывает дождь','Так работает магнитное поле'], correct:0, fact:'Из-за теплового расширения высота башни может увеличиваться примерно на 15 сантиметров.'},
  {category:'Животные WTF', value:500, question:'Где находится сердце креветки?', answers:['В голове','В хвосте','В клешне','У неё нет сердца'], correct:0, fact:'У креветки сердце расположено в головогруди, рядом с органами пищеварения.'}
];
const hostJokes = [
  'Вопрос такой лёгкий, что даже Wi‑Fi подключился без пароля.',
  'Не переживайте, неправильный ответ тоже ответ. Просто с неожиданным сюжетом.',
  'Сейчас проверим знания. Гуглить нельзя, но уверенный вид приветствуется.',
  'Этот вопрос прислал Дед Мороз. Он сказал, что сам ответил со второй попытки.',
  'Время блеснуть эрудицией ярче новогодней гирлянды.'
];
function decorateFallback(q){ return {...q, host_line:hostJokes[Math.floor(Math.random()*hostJokes.length)], fact:q.fact||'Факт дня: хороший вопрос запоминается лучше, чем пароль от Wi‑Fi.'}; }
function room(id){ if(!rooms.has(id)) rooms.set(id,{players:new Map(),question:null,used:[],started:false}); return rooms.get(id); }
function broadcast(id, message){ const r=rooms.get(id); if(!r)return; const data=JSON.stringify(message); r.players.forEach(p=>{if(p.ws.readyState===WebSocket.OPEN)p.ws.send(data)}); }
function snapshot(id){ const r=room(id); return {type:'state',room:id,started:r.started,question:r.question,players:[...r.players.values()].map(({ws,...p})=>p)}; }
async function generateQuestion(category='Разное', value=300){
  const key=process.env.OPENAI_API_KEY;
  if(!key) return decorateFallback(fallback.find(x=>x.category===category&&x.value===value)||fallback[Math.floor(Math.random()*fallback.length)]);
  const endpoint=process.env.OPENAI_BASE_URL||'https://api.openai.com/v1/chat/completions';
  const body={model:process.env.OPENAI_MODEL||'gpt-4o-mini',temperature:.8,response_format:{type:'json_object'},messages:[{role:'system',content:'Ты весёлый ведущий русскоязычной новогодней викторины для компании друзей. Отвечай только JSON с полями category, value, question, answers (массив из 4 строк), correct (индекс 0-3), host_line, fact. Придумывай вопросы, которые вызывают реакцию «серьёзно?!». Используй неожиданные факты о еде, теле, животных, космосе, истории и странных обычаях. Подойдут форматы «что из этого правда», сравнения по времени и вопросы с неожиданным объяснением. Не делай школьные вопросы вроде столиц и дат без необычного поворота. Вопрос должен быть проверяемым, понятным и подходить по сложности к стоимости. Не используй спорные или непроверяемые утверждения. В fact дай короткое удивительное пояснение после ответа.'},{role:'user',content:`Сгенерируй весёлый новогодний вопрос категории ${category} стоимостью ${value} баллов. Добавь шутливую реплику ведущего и короткий интересный факт.`}]};
  const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!response.ok) throw new Error(`AI API ${response.status}`);
  const json=await response.json(); return JSON.parse(json.choices[0].message.content);
}
const server=http.createServer(async(req,res)=>{
  if(req.url.startsWith('/api/question')&&req.method==='POST'){
    let raw=''; req.on('data',d=>raw+=d); req.on('end',async()=>{try{const input=JSON.parse(raw||'{}');const q=await generateQuestion(input.category,input.value);res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});res.end(JSON.stringify(q));}catch(e){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Не удалось получить вопрос от ИИ',fallback:decorateFallback(fallback[0])}));}});return;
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
