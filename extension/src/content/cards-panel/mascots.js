
window.SmartHighlightMascots = function(shadowRoot){
  var page = shadowRoot.getElementById('page');
  var rootHost = shadowRoot.host;

  var S='stroke="#2b2a4a" stroke-width="2.4" fill="none" stroke-linecap="round"';

  function eye(x,y,r,px,py){
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#fff"/><circle cx="'+(x+px)+'" cy="'+(y+py)+'" r="'+r*.5+'" class="pupil" fill="#2b2a4a"/>';
  }

  function heart(x,y){
    return '<path d="M'+x+' '+(y+6)+'C'+(x-10)+' '+(y-1)+' '+(x-4)+' '+(y-8)+' '+x+' '+(y-3)+'C'+(x+4)+' '+(y-8)+' '+(x+10)+' '+(y-1)+' '+x+' '+(y+6)+'Z" fill="#ff5c8a"/>';
  }

  var smile='<path d="M18 22Q22 26 26 22" '+S+'/>';

  var F={
    idle:function(){
      return eye(12,10,6,1,1)+eye(32,10,6,1,1)+smile;
    },
    wink:function(){
      return eye(12,10,6,1,1)+'<path d="M27 11Q32 5 37 11" '+S+'/>'+smile;
    },
    sleepy:function(){
      return '<path d="M6 10A6 6 0 0 0 18 10Z" fill="#fff"/><path d="M26 10A6 6 0 0 0 38 10Z" fill="#fff"/><circle cx="12" cy="12" r="2.4" fill="#2b2a4a"/><circle cx="32" cy="12" r="2.4" fill="#2b2a4a"/><path d="M5 10H19M25 10H39M19 22H25" '+S+'/><text x="38" y="2" font-size="9" font-weight="700" fill="#8a6a1f">z</text>';
    },
    surprised:function(){
      return eye(12,10,7,0,0)+eye(32,10,7,0,0)+'<ellipse cx="22" cy="24" rx="3" ry="4" fill="#2b2a4a"/>';
    },
    thinking:function(){
      return eye(12,10,5,2,-2)+eye(32,10,5,2,-2)+'<path d="M18 23H26" '+S+'/><text x="39" y="3" font-size="12" font-weight="700" fill="#5d42cf">?</text>';
    },
    happy:function(){
      return '<path d="M6 12Q12 4 18 12M26 12Q32 4 38 12" '+S+'/><path d="M16 20Q22 30 28 20Z" fill="#2b2a4a"/>';
    },
    love:function(){
      return heart(12,9)+heart(32,9)+'<path d="M17 21Q22 28 27 21" '+S+'/>';
    }
  };

  var C=[
    {
      id:'blue',
      dir:'概念解析',
      def:'idle',
      t:'概念解析：碳洩漏',
      p:'某地實施嚴格的減碳政策後，高碳排產業把生產移到管制較寬鬆的國家，全球總排放量反而沒有下降。',
      x:'白話說：像把髒東西從自家搬到鄰居家，總量沒變。'
    },
    {
      id:'purple',
      dir:'影響與案例',
      def:'wink',
      t:'影響與案例',
      p:'碳洩漏會削弱減碳政策的成效，也可能讓本國產業失去競爭力。',
      x:'例：鋼鐵業者考慮把產線轉移到不課碳價的國家；水泥業也出現外移評估。'
    },
    {
      id:'orange',
      dir:'延伸思考',
      def:'sleepy',
      t:'延伸思考',
      p:'碳關稅能有效防止碳洩漏嗎？貿易夥伴會不會把它視為貿易壁壘？',
      x:'再想一步：開發中國家的出口業者要如何因應？'
    }
  ];

  var slow={checked:false},
      js=[],
      timers=[],
      opened=-1,
      gl=12,
      gt=0,
      closing=false,
      R='50% 50% 46% 46%';

  function k(){
    return slow.checked?2.5:1;
  }

  function later(fn,ms){
    timers.push(setTimeout(fn,ms*k()));
  }

  function clear(){
    timers.forEach(clearTimeout);
    timers=[];
  }

  function isMobile(){
    return matchMedia('(max-width: 650px), (pointer: coarse)').matches;
  }

  function viewport(){
    var v=window.visualViewport;
    return {
      left:v?v.offsetLeft:0,
      top:v?v.offsetTop:0,
      width:v?v.width:window.innerWidth,
      height:v?v.height:window.innerHeight
    };
  }

  function cw(){
    return Math.min(340, Math.max(220, window.innerWidth - 28));
  }

  var safeSide='below',lastSelectionRect=null;

  // ==========================================
  // W1-02: Collection integration state
  // ==========================================

  var saveHandler = null;
  var analysisReady = false;
  var saving = false;
  var collectionSaved = false;
  var collectionEpoch = 0;

  var collectionError = "";

  // 403 blocked 狀態：表情維持 idle，並用一個 role=status 播報一次提示
  var blockedMode = false;
  var statusRegion = document.createElement('div');
  statusRegion.setAttribute('role','status');
  statusRegion.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
  page.appendChild(statusRegion);

  function setBlockedMode(on){
    blockedMode=on;
    if(!on)statusRegion.textContent='';
  }

  function setSaveHandler(handler) {
    saveHandler = handler;
    syncSaveButtons();
  }

  function syncSaveButtons() {
    js.forEach(function(d) {
      var btn = d.querySelector('.sv');

      btn.disabled =
        !analysisReady ||
        saving ||
        collectionSaved ||
        typeof saveHandler !== "function";

      btn.setAttribute(
        'aria-pressed',
        String(collectionSaved)
      );

      btn.title = collectionError;

      if (collectionSaved) {
        btn.textContent = '已收藏';
      } else if (saving) {
        btn.textContent = '收藏中';
      } else if (!analysisReady) {
        btn.textContent = '收藏';
      } else if (collectionError) {
        btn.textContent = '收藏失敗，重試';
      } else {
        btn.textContent = '收藏';
      }
    });
  }

  function resetCollection() {
    ++collectionEpoch;

    analysisReady = false;
    saving = false;
    collectionSaved = false;
    collectionError = "";

    syncSaveButtons();
  }

  async function handleSave(d) {
    if (
      !analysisReady ||
      saving ||
      collectionSaved ||
      typeof saveHandler !== "function"
    ) return;

    var epoch = collectionEpoch;

    saving = true;
    collectionError = "";

    syncSaveButtons();

    try {
      var result = await saveHandler();

      if (epoch !== collectionEpoch) return;

      if (!result || result.ok !== true) {
        throw new Error(
          result?.error || "收藏失敗"
        );
      }

      collectionSaved = true;

      face(d, 'love');

      later(function() {
        if (
          epoch === collectionEpoch &&
          d.dataset.s === 'card'
        ) {
          face(d, 'happy');
        }
      }, 1200);

    } catch (err) {

      if (epoch !== collectionEpoch) return;

      collectionError = String(
        err?.message || "收藏失敗"
      );

      console.warn(
        "[Smart Highlight] Collection:",
        collectionError
      );

    } finally {

      if (epoch === collectionEpoch) {
        saving = false;
        syncSaveButtons();
      }

    }
  }

  // ==========================================

  function setStatus(t){
    console.debug("[Smart Highlight]", t);
  }

  function placeSafely(rect){
    lastSelectionRect = rect;

    var v = viewport();
    var width = cw();
    var x = rect.left + rect.width / 2;

    gl = Math.max(12, Math.min(x - 110, v.width - width - 12));
    gt = rect.bottom + 14;

    if (v.height - rect.bottom < 340 && rect.top > 240) {
      gt = rect.top - 92;
    }

    gt = Math.max(12, Math.min(gt, v.height - 90));
  }

  function face(d,n){
    if(blockedMode)n='idle';   // blocked 時表情一律維持 idle（不播放失敗或開心的表情）
    d.querySelector('.face').innerHTML=F[n]();
    d.dataset.expression=n;
  }

  var COL={
    blue:['#d3ebff','#72b4f4'],
    purple:['#e4d8ff','#b79cf5'],
    orange:['#ffebbd','#f4ab45']
  };

  var K='stroke="#2b2a4a" stroke-width="2.2" fill="none" stroke-linecap="round"';

  var ACC={
    blue:{
      b:'<path d="M26 46l-2 7M46 46l2 7" '+K+'/>',
      f:'<g class="ant"><path d="M52 12Q56 -5 68 -3" '+K+'/><circle cx="68" cy="-3" r="3.4" fill="#fff" stroke="#2b2a4a" stroke-width="1.8"/></g>'
    },
    purple:{
      b:'<path d="M27 50l-2 7M45 50l2 7" '+K+'/>',
      f:'<path class="wave" d="M64 26Q76 24 73 10" stroke="#9a7ae6" stroke-width="5" fill="none" stroke-linecap="round"/>'
    },
    orange:{
      b:'<path d="M27 52l-2 6M47 52l2 6" '+K+'/>',
      f:'<g transform="rotate(-12 46 20)"><ellipse cx="46" cy="19" rx="14" ry="6.5" fill="#33406e"/><circle cx="46" cy="12.5" r="2" fill="#33406e"/></g>'
    }
  };

  var P={
    blue:{cx:36,cy:31,rx:38,ry:23,n:3,a:.07,f:.8},
    purple:{cx:36,cy:30,rx:34,ry:28,n:5,a:.1,f:0},
    orange:{cx:37,cy:38,rx:38,ry:18,n:2,a:.04,f:0}
  };

  function bodySvg(id){
    var c=COL[id],a=ACC[id];

    return '<svg class="body" width="1" height="1" aria-hidden="true"><defs><linearGradient id="g-'+id+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="'+c[0]+'"/><stop offset="1" stop-color="'+c[1]+'"/></linearGradient><radialGradient id="r-'+id+'" cx=".3" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><g class="acc">'+a.b+'</g><path class="b1" fill="url(#g-'+id+')"/><path class="b2" fill="url(#r-'+id+')"/><path class="b3" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.6"/><ellipse class="hl" fill="#fff" fill-opacity=".7"/><g class="acc">'+a.f+'</g></svg>';
  }

  function cloud(id){
    var q=P[id],o=[];

    for(var i=0;i<24;i++){
      var t=i/24*6.2832,
          m=1+q.a*Math.cos(q.n*t+q.f),
          sn=Math.sin(t);

      o.push([
        q.cx+q.rx*Math.cos(t)*m,
        q.cy+q.ry*(sn>0?sn*.8:sn)*m
      ]);
    }

    return o;
  }

  function sup(w,h,n){
    var a=w/2,b=h/2,o=[];

    for(var i=0;i<24;i++){
      var t=i/24*6.2832,
          c=Math.cos(t),
          sn=Math.sin(t);

      o.push([
        a+a*Math.sign(c)*Math.pow(Math.abs(c),2/n),
        b+b*Math.sign(sn)*Math.pow(Math.abs(sn),2/n)
      ]);
    }

    return o;
  }

  function pathOf(p){
    var n=p.length,
        d='M'+p[0][0].toFixed(1)+' '+p[0][1].toFixed(1);

    for(var i=0;i<n;i++){
      var a=p[(i+n-1)%n],
          b=p[i],
          c=p[(i+1)%n],
          e=p[(i+2)%n];

      d+='C'+
        (b[0]+(c[0]-a[0])/6).toFixed(1)+' '+
        (b[1]+(c[1]-a[1])/6).toFixed(1)+' '+
        (c[0]-(e[0]-b[0])/6).toFixed(1)+' '+
        (c[1]-(e[1]-b[1])/6).toFixed(1)+' '+
        c[0].toFixed(1)+' '+
        c[1].toFixed(1);
    }

    return d+'Z';
  }

  function draw(d){
    var p=d._p,
        s=pathOf(p),
        x0=1e9,
        x1=-1e9,
        y0=1e9,
        y1=-1e9;

    p.forEach(function(q){
      x0=Math.min(x0,q[0]);
      x1=Math.max(x1,q[0]);
      y0=Math.min(y0,q[1]);
      y1=Math.max(y1,q[1]);
    });

    var b=d.querySelector('.body');

    ['b1','b2','b3'].forEach(function(c){
      b.querySelector('.'+c).setAttribute('d',s);
    });

    var h=b.querySelector('.hl'),
        w=x1-x0,
        ht=y1-y0;

    h.setAttribute('cx',x0+w*.3);
    h.setAttribute('cy',y0+Math.min(ht*.2,16));
    h.setAttribute('rx',w*.18);
    h.setAttribute('ry',Math.min(ht*.08,7));
  }

  function morph(d,to,ms){
    cancelAnimationFrame(d._r);

    if(ms<=1){
      d._p=to;
      draw(d);
      return;
    }

    var from=d._p,
        t0=performance.now();

    (function f(now){
      var u=Math.min(1,(now-t0)/ms),
          v=u-1,
          e=1+2.2*v*v*v+1.2*v*v;

      d._p=from.map(function(q,i){
        return [
          q[0]+(to[i][0]-q[0])*e,
          q[1]+(to[i][1]-q[1])*e
        ];
      });

      draw(d);

      if(u<1){
        d._r=requestAnimationFrame(f);
      }

    })(t0);
  }

  function shape(d,w,h,r){
    d.style.width=w+'px';
    d.style.height=h+'px';

    var to=r===R
      ?cloud(d.dataset.c)
      :sup(w,h,r==='30px'?3:7);

    morph(
      d,
      to,
      (d.style.transition==='none'||
       matchMedia('(prefers-reduced-motion:reduce)').matches)
        ?1
        :520*k()
    );
  }

  function pos(d,l){
    d.style.left=l+'px';
    d.style.top=gt+'px';
  }

  function slot(i){
    return gl+i*84;
  }

  function speed(){
    rootHost.style.setProperty('--t',(.55*k())+'s');
  }

  function def(i){
    face(js[i],C[i].def);
  }

  // ==========================================
  // Create mascot elements
  // ==========================================

  C.forEach(function(c,i){

    var d=document.createElement('div');

    d.className='jelly';
    d.dataset.c=c.id;
    d.dataset.s='hidden';
    d.tabIndex=0;

    d.setAttribute('aria-label',c.dir);
    d.style.animationDelay=(i*.45)+'s';

    d.innerHTML=
      bodySvg(c.id)+
      '<div class="shine"></div>'+
      '<span class="cheek l"></span>'+
      '<span class="cheek r"></span>'+
      '<svg class="face" width="44" height="30" viewBox="0 0 44 30" aria-hidden="true"></svg>'+
      '<div class="skel"></div>'+
      '<span class="lab">'+c.dir+'</span>'+
      '<button class="dismiss-all" type="button">✕ 收起</button>'+
      '<button class="x" type="button" aria-label="告別並關閉">✕</button>'+
      '<div class="card">'+
        '<div class="panel">'+
          '<h2>'+c.t+'</h2>'+
          '<p>'+c.p+'</p>'+
          '<p class="ex">'+c.x+'</p>'+
        '</div>'+
        '<div class="row">'+
          '<a href="https://en.wikipedia.org/wiki/Carbon_leakage" target="_blank" rel="noopener">相關來源 (2)</a>'+
          '<button type="button" class="sv" aria-pressed="false">收藏</button>'+
        '</div>'+
      '</div>';

    page.appendChild(d);
    js.push(d);
    def(i);

    d._p=cloud(c.id);

    draw(d);

    // W1-02: Disable collection until analysis is ready.
    d.querySelector('.sv').disabled = true;

    d.addEventListener('click',function(e){
      if(d.dataset.s==='cloud'&&!e.target.closest('button')){
        open(i);
      }
    });

    d.addEventListener('keydown',function(e){
      if(e.key==='Enter'&&d.dataset.s==='cloud'){
        open(i);
      }
    });

    d.addEventListener('mouseenter',function(){
      if(d.dataset.s==='cloud'){
        face(d,'happy');
      }
    });

    d.addEventListener('pointermove',function(e){

      if(d.dataset.s!=='cloud')return;

      var r=d.getBoundingClientRect(),

          dx=Math.max(
            -1,
            Math.min(
              1,
              (e.clientX-r.left-r.width/2)/(r.width/2)
            )
          ),

          dy=Math.max(
            -1,
            Math.min(
              1,
              (e.clientY-r.top-r.height/2)/(r.height/2)
            )
          );

      d.querySelectorAll('.pupil').forEach(function(p){
        p.style.transform=
          'translate('+(dx*2.3)+'px,'+(dy*1.8)+'px)';
      });

    });

    d.addEventListener('mouseleave',function(){
      if(d.dataset.s==='cloud'){
        def(i);
      }
    });

    d.querySelector('.x').addEventListener('click',function(e){
      e.stopPropagation();
      close();
    });

    d.querySelector('.dismiss-all').addEventListener('click',function(e){
      e.stopPropagation();
      close();
    });

    // W1-02: Shared knowledge collection button.

    var sv = d.querySelector('.sv');

    sv.addEventListener('click', function(e) {
      e.stopPropagation();
      handleSave(d);
    });

  });

  // ==========================================
  // Update existing cards
  // ==========================================

  function updateCards(data){

    var mapping=['blue','pupu','oji'];

    mapping.forEach(function(key,i){

      var card=data.cards[key];
      var d=js[i];

      C[i].t=card.title;
      C[i].p=card.body;
      C[i].x=card.extra;

      d.querySelector('.panel h2').textContent=card.title;
      d.querySelector('.panel p').textContent=card.body;
      d.querySelector('.panel .ex').textContent=card.extra;

      // Hide the fixed demo source.
      d.querySelector('.card .row a').hidden=true;

    });

    if(opened!==-1&&js[opened].dataset.s==='card'){

      if(isMobile()){
        fitOpenCard(js[opened]);
      }else{
        shape(
          js[opened],
          cw(),
          js[opened].querySelector('.card').offsetHeight+66,
          '28px'
        );
      }

    }

  }

  function showCardMessage(title,message){

    js.forEach(function(d){

      d.querySelector('.panel h2').textContent=title;
      d.querySelector('.panel p').textContent=message;
      d.querySelector('.panel .ex').textContent='';
      d.querySelector('.card .row a').hidden=true;

      var old=d.querySelector('.card .row .blocked-action');
      if(old)old.remove();

    });

  }

  function showClouds(rect){

    ++switchToken;

    clear();
    speed();

    opened=-1;
    closing=false;

    placeSafely(rect);

    js.forEach(function(d,i){

      d.style.transition='none';

      shape(d,72,58,R);
      pos(d,slot(i));

      d.style.zIndex=5;
      d.dataset.s='hidden';
      d.classList.remove('arriving');

      def(i);

    });

    void page.offsetWidth;

    js.forEach(function(d,i){

      d.style.transition='';

      later(function(){

        d.dataset.s='cloud';

        d.classList.add('arriving');

        face(d,'surprised');

        later(function(){

          d.classList.remove('arriving');

          if(d.dataset.s==='cloud'){
            def(i);
          }

        },i===2?850:700);

      },i*140);

    });

  }

  // Each spirit is an independent card.
  // The other two remain selectable.

  var switchToken=0;

  function open(i){

    if(closing||js[i].dataset.s!=='cloud')return;

    var token=++switchToken;

    clear();
    speed();

    if(opened!==-1&&opened!==i){

      var old=opened,
          prev=js[old];

      prev.dataset.s='stretch';

      shape(
        prev,
        Math.min(190,cw()),
        58,
        '30px'
      );

      face(prev,C[old].def);

      later(function(){

        if(token!==switchToken)return;

        shape(prev,72,58,R);
        pos(prev,slot(old));

        prev.dataset.s='cloud';
        prev.style.zIndex=5;

        def(old);

        expand(i,token);

      },240);

    }else if(opened===-1){

      expand(i,token);

    }

  }

  // Keep expanded cards inside the visible viewport.

  function dockFor(desired){

    var v=viewport(),
        m=12,
        rowTop=gt-36,
        rowBot=gt+96;

    var below=v.top+v.height-m-rowBot,
        above=rowTop-(v.top+m);

    var side=
      (below>=Math.min(desired,200)||below>=above)
        ?'below'
        :'above';

    var space=side==='below'?below:above,
        h=Math.max(110,Math.min(desired,space));

    return {
      side:side,
      h:h,
      top:side==='below'?rowBot:rowTop-h
    };

  }

  function fitOpenCard(d){

    if(!isMobile())return;

    var v=viewport(),
        width=cw(),
        c=d.querySelector('.card');

    c.style.width=(width-28)+'px';

    var dk=dockFor(
      Math.min(c.scrollHeight,390)+66
    );

    d.style.setProperty(
      '--sh-card-content-max',
      Math.max(60,dk.h-66)+'px'
    );

    d.style.left=
      Math.max(
        v.left+12,
        Math.min(gl,v.left+v.width-12-width)
      )+'px';

    d.style.top=dk.top+'px';

    shape(d,width,dk.h,'28px');

  }

  function expand(i,token){

    if(token!==switchToken||closing)return;

    opened=i;

    var d=js[i];

    d.style.zIndex=1002;

    if(isMobile()){

      var c0=d.querySelector('.card'),
          v0=viewport();

      c0.style.width=(cw()-28)+'px';

      var dk=dockFor(
        Math.min(c0.scrollHeight,390)+66
      );

      d.style.left=
        Math.max(
          v0.left+12,
          Math.min(gl,v0.left+v0.width-12-cw())
        )+'px';

      d.style.top=
        (
          dk.side==='below'
            ?dk.top
            :dk.top+dk.h-58
        )+'px';

    }else{

      d.style.left=gl+'px';
      d.style.top=(gt+92)+'px';

    }

    d.dataset.s='stretch';

    shape(
      d,
      Math.min(250,cw()),
      58,
      '30px'
    );

    face(
      d,
      i===0?'surprised':i===1?'wink':'sleepy'
    );

    later(function(){

      if(token!==switchToken||closing)return;

      var c=d.querySelector('.card');

      c.style.width=(cw()-28)+'px';

      d.dataset.s='card';

      if(isMobile()){

        fitOpenCard(d);

      }else{

        shape(
          d,
          cw(),
          c.offsetHeight+66,
          '28px'
        );

      }

      face(
        d,
        i===0?'idle':i===1?'happy':'thinking'
      );

    },i===0?320:i===1?440:560);

  }

  function close(){
    resetCollection();

    if(closing)return;

    closing=true;

    ++switchToken;

    clear();
    speed();

    var i=opened;

    js.forEach(function(d,j){

      if(j===i){

        d.dataset.s='stretch';

        shape(
          d,
          Math.min(190,cw()),
          58,
          '30px'
        );

        face(
          d,
          j===0?'wink':j===1?'happy':'sleepy'
        );

      }else if(d.dataset.s==='cloud'){

        face(
          d,
          j===0?'wink':j===1?'happy':'sleepy'
        );

      }

    });

    later(function(){

      js.forEach(function(d){

        shape(d,72,58,R);

        d.dataset.s='farewell';

        d.classList.remove('arriving');

      });

      later(function(){

        js.forEach(function(d){

          d.dataset.s='hidden';
          d.style.zIndex=5;

        });

        opened=-1;
        closing=false;

      },210);

    },90);

  }

  // Selection state retained from the original version.

  var hideT=0,
      hold=false,
      lastRect=null,
      selectionTimer=0,
      lastSelectionKey='',
      selectionEpoch=0;

  var pendingSelection=null,
      pendingExpiry=0,
      pendingTimer=0,
      lastCaptureTime=0;

  // ==========================================
  // Public mascot API
  // ==========================================

  function show(rect){
    setBlockedMode(false);
    resetCollection();

    showCardMessage(
      '正在分析',
      '正在理解文章語境……'
    );

    showClouds(rect);

  }

  function update(data){

    if(!data||!data.cards)return;

    setBlockedMode(false);

    updateCards(data);
    analysisReady = true;
    syncSaveButtons();

  }

  function error(message){
    setBlockedMode(false);
    resetCollection();

    showCardMessage(
      '分析失敗',
      String(message||'請稍後再試')
    );

  }

  /**
   * 403 NOT_AUTHORIZED 的 blocked 狀態（不是「分析失敗」）：三張卡都換成提示，不放重試鈕。
   * info: { title, message, link?: { href, text } }。收藏鈕維持可按（B-2），所以不呼叫 resetCollection()。
   */
  function blocked(info){

    setBlockedMode(true);
    showCardMessage(info.title,info.message);

    js.forEach(function(d){face(d,'idle');});

    // 三卡沒有產生，但收藏仍可按（B-2）
    analysisReady = true;
    syncSaveButtons();

    statusRegion.textContent=info.title+'。'+info.message;   // 只播報一次

    if(info.link){

      // 按鈕，不是 <a href="chrome-extension://…">：網頁不能直接開擴充功能頁面
      js.forEach(function(d){

        var b=document.createElement('button');
        b.type='button';
        b.className='blocked-action';
        b.textContent=info.link.text;
        b.addEventListener('click',function(e){
          e.stopPropagation();
          info.link.onClick();
        });
        d.querySelector('.card .row').appendChild(b);

      });

    }

  }

  function hide(){

    close();

  }

  // W1-02: Expose collection integration interface.

  window.__smartHighlightMascots = {
    show: show,
    update: update,
    error: error,
    blocked: blocked,
    hide: hide,
    setSaveHandler: setSaveHandler
  };

  return window.__smartHighlightMascots;

};
