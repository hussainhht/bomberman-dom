function checkPage({mode,crowd,example,width,height}) {
 const fail=(v,label)=>{if(!v)throw Error(JSON.stringify({mode,crowd,example,width,label}))};
 const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
 const scale=width/1280, r=$('.design-stage').getBoundingClientRect();
 fail(innerWidth===width&&innerHeight===height,'content size');fail(Math.abs(r.width-width)<.1&&Math.abs(r.height-height)<.1,'whole stage');
 fail(document.documentElement.scrollWidth===width&&document.documentElement.scrollHeight===height,'page fit');
 fail($('.side-panel').scrollHeight<=$('.side-panel').clientHeight+1,'side panel fit');
 fail($$('.tile').length===143&&$$('.player-card').length===(mode==='four'?4:2),'floor/roster');
 fail(!document.querySelector('canvas,[data-combat],.combat-tools'),'DOM only/exclusive sample');
 const values={start:'05:00',elapsed:'02:57','last-second':'00:01',zero:'00:00',winner:'02:38','time-draw':'00:00'};
 fail($('.match-time-digits').textContent===values[example],'supplied time text');
 fail($('.match-time-digits')===window.clockNode,'clock node reused');
 fail($('.match-time-digits').offsetWidth===126&&$('.match-time-digits').offsetHeight===36,'stable clock box');
 fail(window.savedNodes.every(([selector,el])=>$(selector)===el),'tile/obstacle/player/body/label/card reuse');
 const final=['winner','time-draw'].includes(example), winner=example==='winner';
 fail(!!$('.match-result')===final,'only explicitly supplied result');
 fail($('[aria-label="Next time sample"]').disabled===(example==='zero'||final),'bounded next');
 if(final)fail($('.match-result h3').textContent===(winner?'Winner':'Draw — time expired'),'result heading');
 if(winner)fail($('.match-winner').textContent==='Heisenberg_Alpha','supplied winner');
 if(example==='zero')fail($('.match-waiting').textContent==='00:00 · Awaiting supplied result','zero waits');
 const lives=example==='start'?[3,3,3,3]:winner?[2,0,0,0]:[2,1,3,2];
 for(const [i,id] of ['example-walter','example-jesse','example-hank','example-gus'].slice(0,mode==='four'?4:2).entries()) {
  const card=$(`[data-player-card="${id}"]`),body=$(`[data-entity="${id}"]`),label=$(`[data-player-label="${id}"]`);
  fail(card.querySelector('.lives').getAttribute('aria-label')===`${lives[i]} example lives`,'actual lives');
  fail(card.classList.contains('eliminated')===(winner&&i>0)&&body.classList.contains('eliminated')===(winner&&i>0),'supplied elimination');
  if(final)fail(card.querySelector('.combat-player-status').textContent===`${lives[i]}/3 final lives${winner&&i>0?' · OUT':''}`,'numeric final lives');
  fail(card.querySelector('.card-name').textContent===label.querySelector('.player-name').firstChild.textContent,'stable identity');
  const name=card.querySelector('.card-name');fail(name.scrollWidth<=name.clientWidth+1,'card name fits');
 }
 const combat=$('.combat-toggle').getBoundingClientRect(),match=$('.match-toggle').getBoundingClientRect(),typo=$('.typography-sample').getBoundingClientRect();
 fail(Math.abs(combat.height-44*scale)<.1&&Math.abs(match.height-44*scale)<.1,'single-line sample toggles');
 fail(combat.right<match.left&&match.right<typo.left,'sample toggles fit reserved strip');
 fail($$('.timer-digits').every((e,i)=>e===window.timerNodes[i]&&e.offsetWidth===144&&e.offsetHeight===42&&e.textContent===['05:00','00:00'][i]),'static typography preserved');
 const sprite=$('.walter-review-sprite');fail(getComputedStyle(sprite).backgroundImage.includes('/walter-sample-v4/walk.png')&&getComputedStyle(sprite).backgroundSize==='288px 256px','v4 preserved');
 fail(window.artPending.size===1,'only existing art clock');
 fail(getComputedStyle(document.body).fontFamily.includes('Noto Sans')&&getComputedStyle($('h1')).fontFamily.includes('Black Ops One')&&getComputedStyle($('.match-time-digits')).fontFamily.includes('DSEG7-Classic'),'font roles');
 return {mode,crowd,example,width,height,scale,time:values[example],lives:lives.slice(0,mode==='four'?4:2),final,panelHeight:$('.side-panel').scrollHeight,reused:true,oneArtClock:true};
}
