import * as R from "../scripts/regras.mjs";
const d=()=>1+Math.floor(Math.random()*20);
console.log("bônus  complicação  custo  pleno   (normal | vantagem)");
for(const b of [-2,0,2,3,5,7,8]){const n={},v={};for(let i=1;i<=20;i++){const g=R.avaliar(i,b).grau;n[g]=(n[g]||0)+5;for(let j=1;j<=20;j++){const h=R.avaliar(Math.max(i,j),b).grau;v[h]=(v[h]||0)+.25;}}
const f=o=>["complicacao","custo","pleno"].map(k=>String(Math.round(o[k]||0)).padStart(3)+"%").join(" ");console.log(String(b).padStart(3),"  ",f(n)," | ",f(v));}
// Julgamento: crime gera pistas, turma acha uma parte, usa cada prova uma vez; culpado atrapalha 1x por rodada.
function julgamento({jog=5,bonusCrime=4,bonusDebate=3,tumultoMax,achados=.85,meta=3}){
 let p=2;for(let i=0;i<3;i++)p+=R.pistasDoPilar(R.avaliar(d(),bonusCrime).grau);
 let provas=0;for(let i=0;i<p;i++)if(i<4||Math.random()<achados)provas++;
 const total=3*meta;let m=0,t=0,ac=0;
 while(true){for(let j=0;j<jog;j++){ac++;let g;
   if(provas>0){provas--;g=R.avaliar(d(),bonusDebate+1+Math.floor(Math.random()*2)).grau;}
   else{g=R.avaliar(d(),bonusDebate).grau;}
   const e=R.efeitoNoJulgamento(g);m+=provas>=0&&g?(e.marcas):0;t+=e.tumulto;
   if(m>=total)return{ok:3,ac,t,p};if(t>=tumultoMax)return{ok:Math.floor(m/meta),ac,t,p};}
  t++; if(Math.random()<.5&&m>0)m--; if(t>=tumultoMax)return{ok:Math.floor(m/meta),ac,t,p};}
}
for(const jog of [4,6])for(const T of [6,8,10]){const N=20000,c=[0,0,0,0];let a=0,ps=0;for(let i=0;i<N;i++){const r=julgamento({jog,tumultoMax:T});c[r.ok]++;a+=r.ac;ps+=r.p;}
console.log(`jogadores ${jog} tumulto ${T}: perguntas fechadas 0/1/2/3 =`,c.map(x=>Math.round(100*x/N)+"%").join(" "),"| argumentos",(a/N).toFixed(1),"| pistas",(ps/N).toFixed(1));}
