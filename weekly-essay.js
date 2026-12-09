import {koreaWeekStart} from './mini-task.js';

const groupedTopics={
  Education:[
    'Should schools teach financial literacy as a required subject?',
    'Should university education be free for everyone?',
    'Is practical experience more valuable than academic qualifications?',
    'Should students be allowed to choose most of their school subjects?',
    'Do examinations measure learning effectively?',
    'Should schools limit the use of smartphones during lessons?',
    'Is online learning as effective as classroom learning?',
    'Should schools give more time to arts and physical education?',
    'Who should be responsible for teaching children good habits: schools or families?',
    'Should universities focus more on preparing students for employment?'
  ],
  Technology:[
    'Does artificial intelligence create more opportunities than risks for workers?',
    'Should governments regulate the use of facial recognition?',
    'Have digital devices improved the quality of everyday communication?',
    'Should children learn to code at school?',
    'Is dependence on navigation apps weakening useful skills?',
    'Should companies be allowed to collect personal data to improve services?',
    'Can technology solve the problem of social isolation?',
    'Should important public services remain available offline?',
    'Do social media platforms have a duty to limit misinformation?',
    'Will automation make working life better for most people?'
  ],
  Environment:[
    'Should individuals or governments take primary responsibility for reducing waste?',
    'Is public transport the best way to reduce urban pollution?',
    'Should new buildings be required to meet strict energy standards?',
    'Can economic growth and environmental protection go together?',
    'Should cities restrict private cars in their centres?',
    'Is protecting biodiversity more urgent than developing new land?',
    'Should governments invest more in renewable energy than in fossil fuels?',
    'Can changing consumer habits significantly reduce climate impacts?',
    'Should businesses pay for the environmental damage they cause?',
    'Are local environmental projects as important as national policies?'
  ],
  Health:[
    'Should governments spend more on prevention than on treatment?',
    'Is public education the best way to improve healthy eating?',
    'Should employers be responsible for supporting workers’ mental health?',
    'How can cities encourage people to be more physically active?',
    'Should sugary drinks be taxed to improve public health?',
    'Does remote healthcare improve access to medical advice?',
    'Should schools provide more education about sleep and stress?',
    'Is personal choice or public policy more important for a healthy population?',
    'Should healthcare systems prioritise equal access over patient choice?',
    'Can community programmes reduce loneliness and its health effects?'
  ],
  Work:[
    'Should employees have the right to work from home?',
    'Is a four-day working week beneficial for society?',
    'Should employers value skills more than degrees when hiring?',
    'Does job security matter more than a high salary?',
    'Should companies provide paid time for professional learning?',
    'Are flexible working hours helpful for families and businesses?',
    'Should older workers be encouraged to remain in employment?',
    'Is teamwork more important than individual performance at work?',
    'Should unpaid internships be prohibited?',
    'How can employers make workplaces more inclusive?'
  ],
  Society:[
    'Should volunteering be part of every student’s education?',
    'Do public spaces help strengthen local communities?',
    'Should governments do more to reduce the gap between rich and poor?',
    'Is it better to preserve traditions or adapt them to modern life?',
    'Can neighbourhood projects reduce social isolation?',
    'Should young adults be encouraged to live independently?',
    'Do people have a responsibility to support others in their community?',
    'Are large cities becoming less suitable for raising children?',
    'Should governments provide more support for unpaid carers?',
    'Does a diverse society benefit from a shared national culture?'
  ],
  Cities:[
    'Should cities prioritise pedestrians over cars?',
    'Is building more housing the best response to rising rents?',
    'Should historic buildings be protected even when space is limited?',
    'How can cities make public transport more attractive?',
    'Should urban parks be treated as essential public services?',
    'Are smaller towns better places to live than large cities?',
    'Should local governments limit short-term tourist accommodation?',
    'Can better urban design improve public safety?',
    'Should cities invest in cycling infrastructure before new roads?',
    'How can cities become more accessible to older people?'
  ],
  Economy:[
    'Should governments support small businesses more than large companies?',
    'Is tourism a reliable source of economic growth?',
    'Should essential goods be protected from sharp price increases?',
    'Does international trade benefit local communities?',
    'Should consumers favour locally produced goods?',
    'Is reducing poverty more important than increasing overall wealth?',
    'Should governments provide a basic income to citizens?',
    'Are cashless payments beneficial for everyone?',
    'Should businesses be required to publish their pay gaps?',
    'Can economic development improve quality of life without increasing consumption?'
  ],
  Media:[
    'Should news organisations prioritise accuracy over speed?',
    'Can social media be a reliable source of news?',
    'Should advertising aimed at children be restricted?',
    'Do documentaries change public opinion more effectively than news reports?',
    'Should schools teach students how to evaluate online information?',
    'Are personalised news feeds harmful to public debate?',
    'Should public broadcasters receive government funding?',
    'Does celebrity culture have a negative effect on young people?',
    'Can entertainment media help people understand social issues?',
    'Should platforms be responsible for harmful content shared by users?'
  ],
  Government:[
    'Should governments invest more in public transport than in new roads?',
    'Is local government better placed than national government to solve community problems?',
    'Should citizens be required to vote in elections?',
    'How should governments balance public safety and personal privacy?',
    'Should public money support cultural institutions?',
    'Is it better to fund universal services or target those most in need?',
    'Should governments set long-term goals beyond election cycles?',
    'Can public consultation improve major policy decisions?',
    'Should governments regulate the prices of essential services?',
    'What is the most effective way to build trust in public institutions?'
  ]
};

export const DEFAULT_ESSAY_TOPICS=Object.entries(groupedTopics).flatMap(([domain,prompts])=>prompts.map((prompt,index)=>({id:`seed:${domain.toLowerCase()}:${index+1}`,domain,prompt})));
export const ESSAY_DOMAINS=Object.keys(groupedTopics);

export function essayTopicsWithChanges(changes=[]){
  const overrides=new Map(changes.map(topic=>[topic.id,topic]));
  return [...DEFAULT_ESSAY_TOPICS.map(topic=>({...topic,...overrides.get(topic.id)})),...changes.filter(topic=>!topic.id?.startsWith('seed:'))].filter(topic=>!topic.deletedAt);
}

export function weeklyEssayCandidates(cards,tasks,now=Date.now()){
  const weekStart=koreaWeekStart(now);
  const practiced=new Set(tasks.filter(task=>task.purpose==='write'&&!task.deletedAt&&(task.attempts||[]).length>0)
    .flatMap(task=>task.cardIds||task.cards?.map(card=>card.id)||[]));
  const used=new Set(tasks.filter(task=>task.kind==='weekly-essay'&&task.completedAt&&!task.deletedAt)
    .flatMap(task=>task.cardIds||[]));
  const eligible=cards.filter(card=>card.type!=='words'&&card.sources?.length
    &&[card.id,...(card.legacyIds||[])].some(id=>practiced.has(id)));
  const addedAt=card=>{
    const dates=card.sources.map(source=>Number((source.note||source.entry)?.createdAt||source.item?.createdAt)||0).filter(Boolean);
    return dates.length?Math.min(...dates):0;
  };
  const fresh=[],carryover=[],repeated=[];
  for(const card of eligible){
    if([card.id,...(card.legacyIds||[])].some(id=>used.has(id))){repeated.push(card);continue}
    if(addedAt(card)>=weekStart)fresh.push(card);
    else carryover.push(card);
  }
  return {weekStart,fresh,carryover,repeated};
}

export function pickWeeklyEssayCards(candidates,limit=30,random=Math.random){
  const shuffle=items=>{const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}return copy};
  const fresh=shuffle(candidates.fresh),carryover=shuffle(candidates.carryover),repeated=shuffle(candidates.repeated||[]),picked=[];
  while(picked.length<limit&&(fresh.length||carryover.length)){
    if(fresh.length)picked.push(fresh.pop());
    if(picked.length<limit&&carryover.length) picked.push(carryover.pop());
  }
  while(picked.length<limit&&repeated.length)picked.push(repeated.pop());
  return picked;
}

export function expressionUsedInEssay(form,essay){
  if(/[+]|\b(?:A|B)\b/.test(form))return false;
  const normalize=value=>String(value||'').toLocaleLowerCase('en').replace(/[^a-z0-9\s'-]/g,' ').replace(/\s+/g,' ').trim();
  const phrase=normalize(form),text=normalize(essay);
  return phrase.length>=4&&(' '+text+' ').includes(' '+phrase+' ');
}
