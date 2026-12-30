'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const groups=CHAPTERS.map(([label,ids])=>[label,ids.split(' ')]);
 const symbols=(key,cls='')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#'+key+'"/></svg>';
 const pad=x=>('0'+x).slice(-2);
 const scene=$('scene'),stage=$('stage'),photo=$('photo'),levels=$('levels');
 const targets={P17:[0,-26,89],P16:[-1,8,83],P15:[0,2,89],P01:[0,29,91],P02:[-3,30,89],P03:[-3,9,88],P04:[0,3,78],P05:[3,11,78],P06:[0,6,86],P07:[-2,1,80],P08:[0,-18,79],P09:[-116,-5,76],P10:[0,0,78],P11:[10,-27,86],P12:[0,-3,78],P13:[0,-9,73],P14:[-7,25,79]};
 const elevation=n=>(n<0?'−':n>0?'+':'')+Math.abs(n).toFixed(3)+' m';
 const portrait=id=>/^M8[1-9]$/.test(id);
 const gardenView=id=>id[0]==='M'&&+id.slice(1)>=55&&+id.slice(1)<=70;
 const file=id=>(id[0]==='A'?'./floors/'+id+'.avif':id[0]==='P'?'./pano/'+id+'.avif':id[0]==='H'?'./plans/'+id+'.avif':'./gallery/'+id+'.avif')+'?v=7';
 const type=id=>id[0]==='P'?'pano':id[0]==='H'?'plan':id==='A10'||(id[0]==='M'&&+id.slice(1)>=50&&+id.slice(1)<=54)?'cut':'still';
 const kind=id=>id[0]==='D'?'05':({pano:'03',plan:'04',cut:'02',still:'01'})[type(id)];
 const tag=id=>portrait(id)?'人物':id==='M70'?'平面':id[0]==='D'?'細部':id[0]==='A'?'分解':({pano:'360°',plan:'平面',cut:'断面',still:'眺め'})[type(id)];
 const make=(node,props)=>Object.assign(document.createElement(node),props);
 let chapter=-1,current='',mode='still',index=0,zoom=1,tx=0,ty=0;
 let pnt=null,panActive=false,timer=0,gridReady=false,serial=0;
 const assigned=new Map(groups.map((g,i)=>[i,g[1][0]]));
 const maps={
   M32:[330,-34.002,{P01:[-0.78100,-15.13700],P02:[-13.29100,-7.93200],P03:[-18.06700,-49.91900],P12:[-16.97700,31.36900],P13:[27.11600,-43.15300],P14:[0.79100,-26.98700],P15:[41.64000,6.35700],P16:[-46.88900,-76.06300],P17:[58.71600,-124.99400]}],
   H01:[23.614,0,{P11:[-.832,-4.885]}],
   H02:[23.614,0,{P10:[.070,-.723]}],
   H03:[17.929,0,{P04:[-.377,-2.293],P05:[1.093,3.325]}],
   H04:[11.93,0,{P06:[-.712,-1.078]}],
   H08:[11.991,0,{P07:[-.837,-.563]}],
   H09:[11.991,0,{P08:[.011,1.235]}],
   H10:[11.991,0,{P09:[-.851,1.506]}]
 };
 const points=$('stations'),plot=$('plot'),locate=$('locate');
 const pointMap=new Map();
 for(const [k,[,,pts]] of Object.entries(maps))for(const id of Object.keys(pts))pointMap.set(id,k);
 let plotting=false,priorPano='';
 function mapLabels(){
    const place=pointMap.get(current);
    const room=['M89','M19','D14','D19','D20','D21','D22','D23','D24'].includes(current);
    const tower=({"M01":1,"M02":1,"M04":1,"M05":1,"M06":2,"M07":6,"M08":6,"M09":8,"M20":1,"M22":1,"M23":9,"M25":3,"M27":1,"M34":9,"M50":6,"M51":8,"M52":2,"M54":4,"D01":1,"D02":1,"D03":1,"D04":6,"D05":2,"D06":4,"D07":6,"D08":6,"D09":7,"D10":8,"D11":9,"D12":9,"A01":4,"A04":1,"A05":2,"A06":4,"A07":6,"A08":8,"A09":9,"A10":3})[current];
    const garden=gardenView(current);
    locate.hidden=!place&&!room&&!tower&&!garden;
    if(garden){
       locate.href='./garden.html#'+(Number(current.slice(1))<61?'M70':current);
       locate.textContent=current==='M70'?'第5版と比較':'庭園案内図';
    }plot.hidden=!maps[current];
    if(tower){locate.href='./tower.html#f='+tower;locate.textContent='塔を回して見る';}
    if(room){locate.href='./inn.html#'+(current==='M89'?'D20':current);locate.textContent='一階の間取り';}
    if(place){
       locate.href='#'+place;
       locate.textContent=place==='M32'?'街区図':'この階の平面';
    }
    const visible=!!maps[current]&&plotting;
    plot.setAttribute('aria-pressed',visible?'true':'false');
    plot.title=visible?'撮影地点を隠す':'360度カメラの位置を表示';
    points.hidden=!visible;
    if(!visible){points.replaceChildren();return;}
    const [span,y0,positions]=maps[current];
    const w=stage.clientWidth,h=stage.clientHeight;
    const scale=Math.min(w,h*(current==='M32'?1.5:1))*zoom/span;
    const dot=current==='M32'?Math.min(35,Math.max(24,scale*10.42)):34;
    points.style.setProperty('--dot',dot+'px');
    if(points.dataset.floor!==current||!points.children.length){
      points.replaceChildren();
      points.dataset.floor=current;
      for(const id of Object.keys(positions)){
        const pin=make('a',{href:'#'+id,title:'360° '+CARDS[id][0],textContent:id.slice(1)});
        pin.setAttribute('aria-label',pin.title);pin.dataset.pose=id;
        points.appendChild(pin);
      }
    }
    // At narrow widths, separate neighbours. The tail indicates the camera position.
    const pins=[];
    for(const a of points.children){
       const id=a.dataset.pose,[u,v]=positions[id];
       const px=w/2+tx+u*scale,py=h/2+ty-(v-y0)*scale;
       a.hidden=px<0||px>w||py<0||py>h;
       a.classList.toggle('active',id===priorPano);
       if(!a.hidden)pins.push({a,px,py,x:px,y:py});
    }
    for(let pass=0;pass<16;pass++)for(let i=0;i<pins.length;i++)for(let j=0;j<i;j++){
       const a=pins[i],b=pins[j],dx=a.x-b.x,dy=a.y-b.y,dist=Math.hypot(dx,dy)||.01;
       if(dist<dot+4){
         const dl=(dot+4-dist)/dist/2;a.x+=dx*dl;b.x-=dx*dl;a.y+=dy*dl;b.y-=dy*dl;
       }
    }
    for(const {a,px,py,x,y} of pins){
       a.dataset.pointX=px;a.dataset.pointY=py;
       a.style.left=x+'px';a.style.top=y+'px';
       a.style.setProperty('--offset',Math.max(0,Math.hypot(px-x,py-y)-dot/2+1)+'px');
       a.style.setProperty('--theta',Math.atan2(py-y,px-x)+'rad');
    }
 }
 plot.addEventListener('click',()=>{plotting=!plotting;mapLabels();});
 locate.addEventListener('click',()=>{if(pointMap.has(current)){priorPano=current;plotting=true;}});
 $('mapLink').addEventListener('click',()=>{$('help').close();plotting=true;if(current==='M32')mapLabels();});
 function setNote(text,ms=0){
   clearTimeout(timer);$('live').textContent=text;$('live').hidden=!text;
   if(text&&ms)timer=setTimeout(()=>{$('live').hidden=true;},ms);
 }
 function card(id,lazy=false){
   const item=make('a',{href:'#'+id,className:'thumb',title:CARDS[id][0]});
   const im=make('img',{alt:'',decoding:'async',draggable:false,loading:lazy?'lazy':'eager'});
   im.onerror=()=>{im.onerror=null;im.src=file(id);};im.src='./thumb/'+id+(lazy&&portrait(id)?'-face':'')+'.webp?v=7';
   item.append(im,make('span',{textContent:CARDS[id][0]}));item.dataset.aspect=type(id);item.dataset.id=id;
   if(lazy&&portrait(id))item.append(make('small',{textContent:CARDS[id][3]}));
   item.addEventListener('click',()=>{if($('sheet').open)$('sheet').close();});
   return item;
 }
 function makeBar(){
    groups.forEach(([label,ids],i)=>{
      const b=make('button',{type:'button'});
      b.innerHTML=(ids[0].startsWith('P')?symbols('globe'):'')+label+'<small>'+ids.length+'</small>';
      b.onclick=()=>go(assigned.get(i));
      $('chapters').appendChild(b);
    });
 }
 function openIndex(peopleOnly=false){
   $('sheet').classList.toggle('peopleOnly',peopleOnly);
   $('sheetTitle').textContent=peopleOnly?'マルベラの人々':'視点の一覧';
   if(!gridReady){
     groups.forEach(([label,ids])=>{
       const grid=make('div',{className:portrait(ids[0])?'grid portraits':'grid'});
       $('index').append(make('h3',{textContent:label}),grid);
       ids.forEach(id=>grid.appendChild(card(id,true)));
     });gridReady=true;
   }
   $('index').querySelectorAll('.thumb').forEach(a=>a.setAttribute('aria-current',a.dataset.id===current?'true':'false'));
   $('sheet').showModal();
   const selected=$('index').querySelector('[aria-current=true]');
   if(peopleOnly)$('sheet').scrollTop=0;
   else if(selected)selected.scrollIntoView({block:'center'});
 }
 function go(id){
    if(!(id in CARDS))return;
    if(location.hash!=='#'+id)location.hash=id;
    else show(id);
 }
 function advance(direction){
    const ids=groups[chapter][1];
    go(ids[(index+direction+ids.length)%ids.length]);
 }
 function center(el,container){
    const left=el.getBoundingClientRect().left-container.getBoundingClientRect().left;
    if(left<0||left+el.offsetWidth>container.clientWidth-1)container.scrollLeft+=left+el.offsetWidth/2-container.clientWidth/2;
 }
 function changeMenu(next){
    chapter=next;
    [...$('chapters').children].forEach((node,i)=>node.setAttribute('aria-pressed',i===chapter?'true':'false'));
    const sel=$('chapters').children[chapter];center(sel,$('chapters'));
    $('strip').replaceChildren(...groups[chapter][1].map(id=>card(id)));
 }
 function pieceLabels(){
   const pieces=$('pieces');
   const visible=current==='A01'&&zoom===1&&!stage.classList.contains('expanded');
   pieces.hidden=!visible;
   if(!visible)return;
   const width=stage.clientWidth,height=stage.clientHeight;
   const px=Math.min(width,1.5*height)/69.31;
   const th=39*Math.PI/180,columns=[-20.9,1.45,21.185,-24.3,-12.15,0,12.15,24.3];
   pieces.replaceChildren();
   for(let i=0;i<8;i++){
      const id='A'+pad(i+2);
      const a=make('a',{href:'#'+id,title:CARDS[id][0]});
      a.setAttribute('aria-label',CARDS[id][0]);
      const v=i<3?-13.622:24.313;
      a.style.left=(width/2+(columns[i]+.75)*px)+'px';
      a.style.top=(height/2-((v-14.773)*Math.sin(th)+(.795-3.01)*Math.cos(th))*px)+'px';
      a.style.width=px*(i===1?13.8:10.7)+'px';
      a.style.height=Math.max(19,px*1.94)+'px';
      pieces.append(a);
   }
 }
 function markLevels(){
    const w=stage.clientWidth,h=stage.clientHeight;
    const visible=current==='M50'&&zoom===1&&!stage.classList.contains('expanded')&&w>=316;
    levels.hidden=!visible;
    if(!visible)return;
    const imgH=Math.min(w*1.5,h),x=w/2;
    const names=['双六の間','地下文庫','記帳の間','下層書庫','下層上廊','上層書庫','上層上廊','閲覧室','閲覧上廊','眺望台'];
    const anchors=[-7.92,-2.313,3.754,9.332,13.292,17.34,21.41,25.465,29.464,34.167];
    levels.replaceChildren();
    for(let k=0;k<10;k++){
       const id='H'+pad(k+1),b=make('a',{href:'#'+id,title:CARDS[id][0]+'　'+elevation(HEIGHTS[k]),className:k%2?'r':''});
       const y=h*.5-(anchors[k]-16.24)*imgH/60.486;
       const reach=(k<2?(.237*imgH):k===2?.105*imgH:.081*imgH);
       const ln=Math.max(7,Math.min(.114*imgH,x-reach-(w<620?68:98)));
       const target=Math.min(reach,Math.max(38,x-(w<620?76:110)));
       b.style.setProperty('--f',y+'px');b.style.setProperty('--reach',target+'px');b.style.setProperty('--rule',ln+'px');
       b.append(make('span',{textContent:names[k]}));levels.append(b);
    }
 }
 function translate(){
    const w=stage.clientWidth,h=stage.clientHeight;
    const base=mode==='plan'?1:mode==='cut'?2/3:mode==='pano'?2:1.5;
    const imageH=Math.min(h,w/base),imageW=base*imageH;
    const limX=Math.max(0,(imageW*zoom-w)*.5),limY=Math.max(0,(imageH*zoom-h)*.5);
    tx=Math.min(limX,Math.max(-limX,tx));ty=Math.min(limY,Math.max(-limY,ty));
    photo.style.transform='translate('+tx+'px,'+ty+'px) scale('+zoom+')';
    stage.classList.toggle('zoomed',zoom>1);
    $('out').disabled=zoom<=1&&!panActive;$('in').disabled=zoom>=6&&!panActive;
    markLevels();mapLabels();pieceLabels();
 }
 function magnify(f,x=0,y=0){
    if(panActive){Panorama.zoom(f);return;}
    const target=Math.max(1,Math.min(6,zoom*f)),k=target/zoom;
    tx=x-(x-tx)*k;ty=y-(y-ty)*k;zoom=target;translate();
 }
 function restore(){
    zoom=1;tx=ty=0;translate();
    if(panActive)Panorama.reset();
 }
 function layout(){
    const aspect=stage.clientWidth/Math.max(1,stage.clientHeight);
    stage.classList.toggle('fit',aspect>1.532||aspect<1.36);
    translate();
    if(panActive)Panorama.draw();
 }
 function expand(){
    const expanded=stage.classList.toggle('expanded');
    document.body.classList.toggle('lock',expanded);
    $('expicon').setAttribute('href',expanded?'#exit':'#full');
    $('expand').title=expanded?'元の大きさに戻す':'画面いっぱいに表示';
    $('expand').setAttribute('aria-label',$('expand').title);
    stage.focus({preventScroll:true});layout();
 }
 function show(id){
    if(id==='people'){
       if(!current)show('M89');
       openIndex(true);
       return;
    }
    if($('sheet').open)$('sheet').close();
    if(!Object.prototype.hasOwnProperty.call(CARDS,id))id='M35';
    const next=groups.findIndex(g=>g[1].includes(id));
    const ticket=++serial;
    if(chapter!==next)changeMenu(next);
    if(current==='M32'&&id!=='M32'&&!pointMap.has(id))plotting=false;
    if(id==='M32'&&current!==id)plotting=true;
    current=id;mode=type(id);index=groups[chapter][1].indexOf(id);assigned.set(chapter,id);
    const [head,desc,links]=CARDS[id],num=Number(id.slice(1));
    const list=groups[chapter][1];
    $('chname').textContent=groups[chapter][0];$('count').textContent=pad(index+1);$('total').textContent=pad(list.length);
    $('title').textContent=head;$('desc').textContent=desc;
    document.title=head+'　｜　硝子塔とマルベラ';
    stage.setAttribute('aria-label',head+'の表示と操作');
    $('original').href=file(id);
    const cmp=['M19','M03','M05','M08','M10','M22','M39','M09'];
    const comp=$('detailCompare'),near=$('nearCompare');
    const atInn=groups[chapter][0]==='砂時計亭'||id==='P03'||id==='M89';
    const atBridge=['M03','M12','M22','M36'].includes(id);
    comp.href='./compare.html#'+(cmp.includes(id)?id:atInn?'M19':'M08');
    comp.textContent=atInn?'看板を比較':'細部を比較';
    if(gardenView(id)){
       comp.href='./garden.html#M70';comp.textContent='庭を比較';
    }
    near.hidden=!atBridge&&!atInn&&!cmp.includes(id);
    near.href=atBridge?'./bridge.html#'+id:comp.getAttribute('href');
    near.classList.toggle('bridge',atBridge);
    near.textContent=atBridge?'石組を比較':comp.textContent;
    if(portrait(id)){
       near.hidden=false;near.href='#people';near.textContent='人物索引';
    }
    $('extra').textContent=id[0]==='A'?'分解模型　フレーム '+pad(num):(mode==='plan'?'床高 '+elevation(HEIGHTS[num-1])+'　上が北\n':'')+'シーン '+kind(id)+'　フレーム '+pad(num);
    $('connect').textContent=portrait(id)?'ゆかりの場所と人々':mode==='plan'?'この階の立体と周辺':mode==='pano'?'次の視点へ':'関連する眺め';
    $('links').replaceChildren(...links.map(key=>{
      const item=make('a',{href:'#'+key}),row=make('span',{});
      if(type(key)==='pano')row.innerHTML=symbols('globe');
      row.append(make('em',{textContent:tag(key)}),document.createTextNode(CARDS[key][0]));
      item.append(row);item.insertAdjacentHTML('beforeend',symbols('arrow'));return item;
    }));
    [...$('strip').children].forEach((el,i)=>el.setAttribute('aria-current',i===index?'true':'false'));
    center($('strip').children[index],$('strip'));
    stage.classList.toggle('clearBase',['M03','M18','M22','M31','M38'].includes(id));
    stage.dataset.mode=mode;stage.classList.add('waiting');$('loading').hidden=false;setNote('');
    const finish=()=>{if(ticket===serial){stage.classList.remove('waiting');$('loading').hidden=true;layout();}};
    pnt=null;stage.classList.remove('dragging');
    Panorama.hide();panActive=mode==='pano';
    restore();
    const plain=(failed=false)=>{
      if(ticket!==serial)return;
      const src=file(id);photo.hidden=false;photo.alt=head;
      photo.onload=()=>{finish();if(failed)setNote('360°の景色を展開した画像を表示しています。');};
      photo.onerror=()=>{finish();setNote('画像を開けませんでした。再読み込みしてください。');};
      photo.src=src;
      if(photo.complete&&photo.naturalWidth)finish();
    };
    if(panActive){
      photo.hidden=true;
      Panorama.load(id,targets[id],()=>{finish();setNote((matchMedia('(pointer: coarse)').matches||stage.clientWidth<535)?'指で見回す　／　＋で拡大':'ドラッグで見回す　／　ホイールで拡大',3000);},
         ()=>{if(ticket!==serial)return;panActive=false;Panorama.hide();plain(true);});
    }else plain();
    if(!stage.classList.contains('expanded')&&stage.getBoundingClientRect().top<-35)stage.scrollIntoView({block:'start'});
 }
 for(const el of document.querySelectorAll('[data-go]'))el.onclick=()=>advance(+el.dataset.go);
 for(const el of document.querySelectorAll('.close'))el.onclick=()=>el.closest('dialog').close();
 for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{
   if(e.target!==d)return;
   const b=d.getBoundingClientRect();
   if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close();
 });
 $('allBtn').onclick=()=>openIndex();
 $('sheet').addEventListener('close',()=>{
   if(location.hash==='#people')history.replaceState(null,'','#'+current);
 });
 $('helpBtn').onclick=()=>$('help').showModal();
 $('in').onclick=()=>magnify(1.43);$('out').onclick=()=>magnify(1/1.43);
 $('expand').onclick=expand;$('recenter').onclick=restore;
 scene.addEventListener('pointerdown',e=>{
    if(e.button!==0||pnt)return;
    pnt={x:e.clientX,y:e.clientY,id:e.pointerId,len:0,t:performance.now()};
    if(panActive||zoom>1){scene.setPointerCapture(e.pointerId);stage.classList.add('dragging');}
 });
 scene.addEventListener('pointermove',e=>{
    if(!pnt||e.pointerId!==pnt.id)return;
    const dx=e.clientX-pnt.x,dy=e.clientY-pnt.y;
    pnt.len+=Math.hypot(dx,dy);pnt.x=e.clientX;pnt.y=e.clientY;
    if(panActive)Panorama.drag(dx,dy);
    else if(zoom>1){tx+=dx;ty+=dy;translate();}
 });
 function release(e){
    if(!pnt||e.pointerId!==pnt.id)return;
    if(pnt.len<6&&e.type==='pointerup'&&performance.now()-pnt.t<400&&!panActive){
       const b=stage.getBoundingClientRect();
       if(zoom>1)restore();else magnify(2.22,e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2);
    }
    pnt=null;stage.classList.remove('dragging');
 }
 scene.addEventListener('pointerup',release);scene.addEventListener('pointercancel',release);
 scene.addEventListener('pointerleave',e=>{if(!scene.hasPointerCapture(e.pointerId))release(e);});
 scene.addEventListener('wheel',e=>{
    if(!panActive&&!stage.classList.contains('expanded')&&zoom===1)return;
    if(e.ctrlKey||e.deltaY===0)return;
    e.preventDefault();const b=stage.getBoundingClientRect();
    magnify(Math.exp(-Math.sign(e.deltaY)*.132),e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2);
 },{passive:false});
 document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return;
    const k=e.key;
    if(k==='Escape'){if(stage.classList.contains('expanded'))expand();else restore();return;}
    if(k==='+'||k==='=')magnify(1.4);
    else if(k==='-')magnify(1/1.4);
    else if(k==='0'||k==='Home')restore();
    else if(k.toLowerCase()==='f')expand();
    else if(k.startsWith('Arrow')){
       const x=(k==='ArrowRight')-(k==='ArrowLeft'),y=(k==='ArrowUp')-(k==='ArrowDown');
       if(panActive&&!e.shiftKey)Panorama.delta(x*6,y*6);
       else if(x)advance(x);else return;
    }else return;e.preventDefault();
 });
 addEventListener('hashchange',()=>{if($('help').open)$('help').close();show(location.hash.slice(1))});
 addEventListener('resize',layout);
 if(window.ResizeObserver)new ResizeObserver(layout).observe(stage);
 makeBar();show(location.hash.slice(1));
})();
