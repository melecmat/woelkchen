// The layer of clouds and the rain in 3D: stacked, see-through sheets between bottom and top of the clouds.
// The mountains cut through them by themselves, because the land sets the depth. Unit: kilometres, heights stretched like the land.
'use strict';window.Clouds=(()=>{
function noise(){const n=256,out=[];let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(const start of[3,6]){const v=new Float32Array(n*n);let amp=1;for(let o=0,f=start;o<5;o++,f*=2,amp*=.55){const g=Float32Array.from({length:f*f},rnd),s=t=>t*t*(3-2*t);
      for(let y=0;y<n;y++){const b=y*f/n,j=b|0,u=s(b-j),j1=(j+1)%f;for(let x=0;x<n;x++){const a=x*f/n,i=a|0,t=s(a-i),i1=(i+1)%f;v[y*n+x]+=amp*((g[j*f+i]*(1-t)+g[j*f+i1]*t)*(1-u)+(g[j1*f+i]*(1-t)+g[j1*f+i1]*t)*u)}}}
    // ranks instead of values: then the threshold 1-c covers exactly the share c
    const id=Uint32Array.from(v.keys()).sort((a,b)=>v[a]-v[b]),r=new Uint8Array(n*n);id.forEach((k,i)=>r[k]=i*255/(n*n-1));out.push(r)}
  const d=new Uint8Array(n*n*4);for(let i=0;i<n*n;i++){d[i*4]=out[0][i];d[i*4+1]=out[1][i];d[i*4+3]=255}return d}
function make(scene,ex,rx,rz){
  const NX=49,NZ=49,LAY=14,N=NX*NZ,P=[],I=[],B=new Float32Array(N*3);
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++)P.push(rx*(2*i/(NX-1)-1),0,rz*(2*j/(NZ-1)-1));
  for(let j=0;j<NZ-1;j++)for(let i=0;i<NX-1;i++){const a=j*NX+i;I.push(a,a+NX,a+1,a+1,a+NX,a+NX+1)}
  const g=new THREE.InstancedBufferGeometry();g.instanceCount=LAY;g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('btc',new THREE.BufferAttribute(B,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('lay',new THREE.InstancedBufferAttribute(Float32Array.from({length:LAY},(_,i)=>i/(LAY-1)),1));g.setIndex(I);
  const t=new THREE.DataTexture(noise(),256,256,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{nz:{value:t},off:{value:new THREE.Vector2()},flip:{value:0},ext:{value:new THREE.Vector2(rx,rz)},dim:{value:1},ca:{value:.19}},
    vertexShader:'attribute vec3 btc;attribute float lay;uniform float flip;varying vec2 p;varying float f,c,d;void main(){f=mix(lay,1.-lay,flip);c=btc.z;p=position.xz;vec4 v=modelViewMatrix*vec4(position.x,mix(btc.x,btc.y,f),position.z,1.);d=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader:`uniform sampler2D nz;uniform vec2 off,ext;uniform float dim,ca;varying vec2 p;varying float f,c,d;
      float n(vec2 q){return clamp((texture2D(nz,q/52.+off).r*.7+texture2D(nz,q/15.-off*1.6).g*.3-.5)*1.3+.5,0.,1.);}
      void main(){if(c<.04)discard;float a=n(p),need=1.-c+.38*f*f+.05*(1.-f),k=smoothstep(need-.03,need+.13,a);
        vec2 e=abs(p)/ext;float r=(1.-smoothstep(.72,1.,length(e)))*smoothstep(1.2,4.5,d);k*=r*ca;if(k<.004)discard;
        float s=n(p+vec2(-1.3,-1.3))-a;gl_FragColor=vec4(mix(vec3(.62,.70,.76),vec3(1.),clamp(.38+.62*f+s*1.5,0.,1.))*dim,k);}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=3;scene.add(mesh);
  // threads of rain from the bottom of the clouds to the ground
  const K=2600,rp=new Float32Array(K*6),ra=new Float32Array(K*2);let s=11;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,sp=Array.from({length:K},()=>[rx*.8*(2*rnd()-1),rz*.8*(2*rnd()-1),rnd()]);
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(rp,3).setUsage(THREE.DynamicDrawUsage));rg.setAttribute('al',new THREE.BufferAttribute(ra,1).setUsage(THREE.DynamicDrawUsage));
  const rm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float a;void main(){if(a<.01)discard;gl_FragColor=vec4(.32,.62,.95,a);}'});
  const rain=new THREE.LineSegments(rg,rm);rain.frustumCulled=false;rain.renderOrder=2;scene.add(rain);
  return{mesh,rain,
    // f(x,z) in km from the middle -> {base,top,cover} in m and %, wet(x,z) -> {p mm/h, ground m}
    update(f,wet,hour){for(let i=0;i<N;i++){const c=f(P[i*3],P[i*3+2]);B[i*3]=c.base*ex/1000;B[i*3+1]=c.top*ex/1000;B[i*3+2]=c.cover/100}g.attributes.btc.needsUpdate=true;m.uniforms.off.value.set(hour%512*.013,hour%512*.021);
      sp.forEach(([x,z,u],i)=>{const q=wet(x,z),c=q.p>.06?f(x,z):null,on=c&&u<Math.min(1,.15+q.p*.7)&&c.base>q.ground+60,k=i*6;ra[i*2]=on?.95:0;ra[i*2+1]=on?.25:0;if(on){rp[k]=x;rp[k+1]=c.base*ex/1000;rp[k+2]=z;rp[k+3]=x-.35;rp[k+4]=Math.max(0,q.ground)*ex/1000;rp[k+5]=z+.35}else rp.fill(0,k,k+6)});rg.attributes.position.needsUpdate=rg.attributes.al.needsUpdate=true},
    show(on){mesh.visible=rain.visible=on},tone(n){m.uniforms.dim.value=n?.72:1;m.uniforms.ca.value=n?.15:.19},drop(){scene.remove(mesh,rain);g.dispose();rg.dispose();m.dispose();rm.dispose();t.dispose()},view(cam){let t=0;for(let i=0;i<N;i+=97)t=Math.max(t,B[i*3]);m.uniforms.flip.value=cam.position.y<t?1:0}}}
return{make}})();
