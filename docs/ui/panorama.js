'use strict';
/* Same-origin equirectangular viewer. One selected texture at a time. */
const Panorama = (() => {
 const canvas=document.getElementById('panoview'), fallback=document.getElementById('cpuview');
 let gl=null,texture,program,u,created=false,soft=false,softLut,source=null;
 let yaw=0,pitch=0,fov=70,home=[0,0,70],handler=0,loadTag=0,loadedId='',active=false,pending=false;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),r=Math.PI/180;
 function shader(type,text){
   const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Shader');
   return s;
 }
 function setup(){
   if(created)return;
   try {
     gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true});
     if(!gl)throw Error('GPU');
     const vert=shader(gl.VERTEX_SHADER,'attribute vec2 pos;varying vec2 p;void main(){p=pos;gl_Position=vec4(pos,0.,1.);}');
     const frag=shader(gl.FRAGMENT_SHADER,[
       'precision highp float;',
       'varying vec2 p;',
       'uniform vec4 view;',
       'uniform sampler2D panorama;',
       'void main(){',
       ' vec3 d=normalize(vec3(p.x*view.x,p.y*view.y,1.));',
       ' float c=cos(view.w),s=sin(view.w);',
       ' vec3 v=vec3(d.x,c*d.y+s*d.z,c*d.z-s*d.y);',
       ' float a=atan(v.x,v.z)+view.z;',
       ' vec2 uv=vec2(fract(0.5+a*0.15915494309),0.5-asin(clamp(v.y,-1.,1.))*0.31830988618);',
       ' gl_FragColor=texture2D(panorama,uv);',
       '}'
     ].join('\n'));
     program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);
     gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Program');
     gl.useProgram(program);u=gl.getUniformLocation(program,'view');
     gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
     const idx=gl.getAttribLocation(program,'pos');
     gl.enableVertexAttribArray(idx);gl.vertexAttribPointer(idx,2,gl.FLOAT,false,0,0);
     texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     gl.uniform1i(gl.getUniformLocation(program,'panorama'),0);
   } catch(e){soft=true;}
   created=true;
 }
 function down(img,maxW){
    const temp=document.createElement('canvas');temp.width=Math.min(img.width,maxW);temp.height=Math.round(temp.width*img.height/img.width);
    const ctx=temp.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,temp.width,temp.height);
    return temp;
 }
 function assign(img){
   setup();softLut=null;
   if(!soft){
     try{
       const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
       const inImg=img.width>max?down(img,max):img;
       gl.bindTexture(gl.TEXTURE_2D,texture);
       gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,inImg);
       if(gl.getError()!==gl.NO_ERROR)soft=true;
     }catch(e){soft=true;}
   }
   if(soft){
     const q=down(img,4096),c=q.getContext('2d');
     softLut={w:q.width,h:q.height,data:new Uint32Array(c.getImageData(0,0,q.width,q.height).data.buffer)};
   }
   source=img;canvas.hidden=soft;fallback.hidden=!soft;
 }
 function render(){
   pending=false;if(!active||!source)return;
   const c=soft?fallback:canvas;
   const box=c.parentElement.getBoundingClientRect();
   if(!box.width||!box.height)return;
   const factor=Math.min(window.devicePixelRatio||1,(soft?1120:3000)/Math.max(box.width,box.height));
   const w=Math.max(1,Math.round(box.width*factor)),h=Math.max(1,Math.round(box.height*factor));
   if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
   const f=Math.tan(.5*r*fov),px=pitch*r,py=yaw*r;
   if(!soft){
     gl.viewport(0,0,w,h);gl.uniform4f(u,f*w/h,f,py,px);gl.drawArrays(gl.TRIANGLES,0,3);
     return;
   }
   const ctx=c.getContext('2d',{alpha:false}),out=ctx.createImageData(w,h),result=new Uint32Array(out.data.buffer);
   const co=Math.cos(px),si=Math.sin(px),src=softLut;
   let k=0;
   for(let j=0;j<h;j++){
     const ry=(1-(j+.5)*2/h)*f,y=co*ry+si,z=co-si*ry;
     for(let i=0;i<w;i++){
        const x=(i+.5-w*.5)*2/h*f;
        let U=.5+(Math.atan2(x,z)+py)/(Math.PI*2);
        const v=.5-Math.atan2(y,Math.sqrt(x*x+z*z))/Math.PI;
        result[k++]=src.data[clamp(Math.floor(v*src.h),0,src.h-1)*src.w+Math.floor((U-Math.floor(U))*src.w)];
     }
   }
   ctx.putImageData(out,0,0);
 }
 function draw(){if(!pending){pending=true;requestAnimationFrame(render);}}
 function set(t,p,f){yaw=((t%360)+540)%360-180;pitch=clamp(p,-89.8,89.8);fov=clamp(f,24,102);draw();}
 function reset(){set(...home);}
 function delta(x,y){set(yaw+x,pitch+y,fov);}
 function drag(x,y){
   const H=Math.max(120,canvas.parentElement.clientHeight);
   const scale=fov/H;
   delta(-x*scale,y*scale);
 }
 function zoom(k){set(yaw,pitch,fov/k);}
 function hide(){
   active=false;loadTag++;loadedId='';source=null;softLut=null;
   canvas.hidden=true;fallback.hidden=true;
   if(handler){handler.onload=handler.onerror=null;handler.removeAttribute("src");handler=0;}
 }
 function load(id,views,done,fail){
   hide();active=true;loadedId=id;const ticket=loadTag;home=views;reset();
   const pic=new Image();handler=pic;pic.fetchPriority='high';pic.decoding='async';
   pic.onload=()=>{if(ticket!==loadTag)return;handler=0;try{assign(pic);reset();render();done();}catch(e){fail(e);}};
   pic.onerror=()=>{if(ticket!==loadTag)return;handler=0;fail();};
   pic.src='./pano/'+id+'.avif?v=7';
 }
 canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    soft=true;if(active&&source){assign(source);draw();}
 });
 return {load,hide,draw,reset,delta,drag,zoom};
})();
