const {Game:G}=require('../js/game.js');const N=+process.argv[2]||200;
const run=(pa,pb,ta,tb)=>{const S=G.create([ta||G.aiTeam(),tb||G.aiTeam()]);const t0=S.P.map(p=>p.team.slice());let n=0;
 while(!S.over){if(++n>2000)throw Error('stuck');const w=S.pend.who;G.act(S,G.think(S,[pa,pb][w]));
  for(const v of[0,1]){const W=G.belief(S,v),k=S.P[1-v].team;const M=G.marg(W);if(!(M[0].reduce((a,b)=>a+b)>.99))throw Error('belief empty');for(let i=0;i<4;i++)if(!(M[i][k[i]]>0))throw Error('truth excluded '+JSON.stringify(S.ops.slice(-3)))}}
 S.t0=t0;return S};
const role=G.ROLES.map(()=>[0,0]);let all=[],first=0,dec=0,time=0,draw=0;
for(let a=0;a<3;a++)for(let b=0;b<3;b++){let w=[0,0,0],r=0,st=[0,0,0,0,0,0];for(let i=0;i<N;i++){const S=run(a,b);w[S.over.win<0?2:S.over.win]++;r+=S.round;all.push(S.round);if(S.over.why==='time')time++;if(S.over.win<0)draw++;else{dec++;if(S.over.win===S.first)first++}
 S.t0.forEach((t,p)=>t.forEach(x=>{role[x][0]++;if(S.over.win===p)role[x][1]++}));const z=S.stat[0];[z.guess,z.hit,z.bluff,z.caught,z.doubt,z.doubtHit].forEach((x,j)=>st[j]+=x)}
 console.log(G.PERSONA[a].n,'vs',G.PERSONA[b].n,w.join('/'),'round',(r/N).toFixed(1),'guess/hit/bluff/caught/doubt/dhit',st.map(x=>(x/N).toFixed(1)).join(' '))}
all.sort((x,y)=>x-y);console.log('rounds p10/50/90',all[all.length*.1|0],all[all.length*.5|0],all[all.length*.9|0],'first win',(first/dec*100).toFixed(0)+'%','time',time,'draw',draw,'of',all.length);
console.log(role.map((x,i)=>G.ROLES[i].n+(x[1]/x[0]*100).toFixed(0)).join(' '));
