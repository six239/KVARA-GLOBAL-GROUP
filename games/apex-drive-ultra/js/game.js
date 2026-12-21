import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const canvas=document.querySelector("#game");
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9bc8dc);scene.fog=new THREE.Fog(0x9bbecb,180,620);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,1200);
scene.add(new THREE.HemisphereLight(0xdff2ff,0x526046,2));
const sun=new THREE.DirectionalLight(0xffefcf,3);sun.position.set(-120,180,90);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-250;sun.shadow.camera.right=250;sun.shadow.camera.top=250;sun.shadow.camera.bottom=-250;scene.add(sun);
const material=(c,r=.7,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const grass=material(0x547d49),asphalt=material(0x252a30,.95),white=material(0xf2f0e4),red=material(0xe84b43);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600),grass);ground.rotation.x=-Math.PI/2;ground.position.y=-.2;ground.receiveShadow=true;scene.add(ground);
const RX=145,RZ=92,WIDTH=22;
function point(t,off=0){const tangent=new THREE.Vector3(-RX*Math.sin(t),0,RZ*Math.cos(t)).normalize();const normal=new THREE.Vector3(-tangent.z,0,tangent.x);return new THREE.Vector3(RX*Math.cos(t),0,RZ*Math.sin(t)).addScaledVector(normal,off)}
function strip(a,b,y,mat){const v=[],idx=[],n=400;for(let i=0;i<=n;i++){const t=i/n*Math.PI*2;for(const o of [a,b]){const p=point(t,o);v.push(p.x,y,p.z)}}for(let i=0;i<n;i++){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2)}const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();const mesh=new THREE.Mesh(g,mat);mesh.receiveShadow=true;scene.add(mesh)}
strip(-WIDTH/2,WIDTH/2,.02,asphalt);strip(-WIDTH/2-.5,-WIDTH/2-.12,.04,white);strip(WIDTH/2+.12,WIDTH/2+.5,.04,white);
for(let i=0;i<180;i++){const t=i/180*Math.PI*2;for(const s of [-1,1]){const p=point(t,s*(WIDTH/2+.7));const kerb=new THREE.Mesh(new THREE.BoxGeometry(4.8,.16,1),i%2?red:white);kerb.position.set(p.x,.12,p.z);kerb.rotation.y=-Math.atan2(-RX*Math.sin(t),RZ*Math.cos(t));scene.add(kerb)}}
for(let i=0;i<120;i++){const p=point(i/120*Math.PI*2);const dash=new THREE.Mesh(new THREE.BoxGeometry(2,.025,.15),white);dash.position.set(p.x,.06,p.z);dash.rotation.y=-Math.atan2(-RX*Math.sin(i/120*Math.PI*2),RZ*Math.cos(i/120*Math.PI*2));scene.add(dash)}
const ocean=new THREE.Mesh(new THREE.PlaneGeometry(1800,1800),material(0x267d9c,.32,.2));ocean.rotation.x=-Math.PI/2;ocean.position.set(0,-.35,-850);scene.add(ocean);
function tree(x,z,s){const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.3*s,.5*s,4*s,7),material(0x59452f));trunk.position.set(x,2*s,z);trunk.castShadow=true;scene.add(trunk);for(let j=0;j<3;j++){const crown=new THREE.Mesh(new THREE.ConeGeometry((3.2-j*.5)*s,5*s,7),material(j===1?0x315f42:0x40764b));crown.position.set(x,(5+j*2.2)*s,z);crown.castShadow=true;scene.add(crown)}}
for(let i=0;i<105;i++){const t=Math.random()*Math.PI*2,s=Math.random()>.5?1:-1,p=point(t,s*(WIDTH/2+14+Math.random()*65));tree(p.x,p.z,.6+Math.random()*.8)}
function block(x,z,w,h,d,c){const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material(c,.5,.15));b.position.set(x,h/2,z);b.castShadow=true;scene.add(b);for(let y=2;y<h-1;y+=3){const win=new THREE.Mesh(new THREE.BoxGeometry(w*.78,.8,.06),new THREE.MeshStandardMaterial({color:0x9ce6f2,emissive:0x214d5a}));win.position.set(x,y,z+d/2+.04);scene.add(win)}}
block(-190,35,35,18,25,0x64737d);block(-202,74,25,11,22,0x89979b);block(190,-50,30,15,25,0x657d87);
for(const side of [-1,1]){const pts=[];for(let i=0;i<=240;i++)pts.push(point(i/240*Math.PI*2,side*(WIDTH/2+2)));const rail=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),500,.22,6,false),material(0xb3bec5,.35,.6));rail.position.y=1;scene.add(rail)}
// Detailed stylized sports coupe, built procedurally so no external model download is required.
const car=new THREE.Group();scene.add(car);const paint=new THREE.MeshPhysicalMaterial({color:0x087fca,metalness:.82,roughness:.22,clearcoat:1});
function box(parent,w,h,d,mat,x,y,z){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
box(car,2.15,.62,4.55,paint,0,.83,0);box(car,2.04,.2,1.25,paint,0,1.17,-1.45);
box(car,1.65,.8,2.05,new THREE.MeshPhysicalMaterial({color:0x142b3b,metalness:.45,roughness:.16,clearcoat:1}),0,1.52,.18);
box(car,1.9,.12,.22,material(0x101820,.4,.4),0,1.12,2.18);box(car,1.7,.12,.12,material(0xff3930,.2),0,1.12,2.32);
box(car,1.8,.1,.2,material(0x101820,.4,.4),0,.63,-2.18);box(car,1.65,.1,.2,material(0xe9f7ff,.2),0,1.02,-2.3);
box(car,1.85,.12,.35,material(0x111820,.3,.5),0,1.75,2);
const wheels=[];
for(const x of [-1.12,1.12])for(const z of [-1.48,1.48]){const pivot=new THREE.Group();pivot.position.set(x,.52,z);car.add(pivot);const tire=new THREE.Mesh(new THREE.CylinderGeometry(.47,.47,.32,24),material(0x101215,.9));tire.rotation.z=Math.PI/2;pivot.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,.34,20),material(0xc5d1d8,.22,.9));rim.rotation.z=Math.PI/2;pivot.add(rim);wheels.push({pivot,tire,front:z<0})}
const headlightMat=new THREE.MeshStandardMaterial({color:0xd9f7ff,emissive:0x8bcfff,emissiveIntensity:1.5});box(car,.38,.13,.06,headlightMat,-.68,1.05,-2.3);box(car,.38,.13,.06,headlightMat,.68,1.05,-2.3);
const keys={};let active=false,elapsed=0,best=null,angle=0,speed=0,steer=0,camMode=0,lap=1,last=performance.now();
addEventListener("keydown",e=>{keys[e.key.toLowerCase()]=true;if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(e.key.toLowerCase()))e.preventDefault();if(e.key.toLowerCase()==="c")camMode=(camMode+1)%3});
addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
document.querySelectorAll("#touch button").forEach(b=>{const k=b.dataset.key;b.addEventListener("pointerdown",e=>{e.preventDefault();keys[k]=true;b.setPointerCapture(e.pointerId)});["pointerup","pointercancel","lostpointercapture"].forEach(ev=>b.addEventListener(ev,()=>keys[k]=false))});
const $=id=>document.getElementById(id);$("start").onclick=()=>{$("menu").style.display="none";active=true;};
function fmt(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+((s%60).toFixed(1)).padStart(4,"0")}
function frame(now){requestAnimationFrame(frame);const dt=Math.min((now-last)/1000,.04);last=now;
if(active){elapsed+=dt;const gas=keys.w||keys.arrowup||keys.gas,brake=keys.s||keys.arrowdown||keys.brake,L=keys.a||keys.arrowleft||keys.left,R=keys.d||keys.arrowright||keys.right,hand=keys[" "];speed+= (gas?29:0)*dt;speed-=(brake?55:0)*dt;speed-=speed*(hand?1.35:.2)*dt;speed=THREE.MathUtils.clamp(speed,-10,100);const input=(R?1:0)-(L?1:0);steer=THREE.MathUtils.lerp(steer,input,.13);angle+=speed*.00062*dt+steer*Math.abs(speed)*.000025*dt;
const p=point(angle);const tangent=new THREE.Vector3(-RX*Math.sin(angle),0,RZ*Math.cos(angle)).normalize();const normal=new THREE.Vector3(-tangent.z,0,tangent.x);const lateral=steer*speed*.00012*90;
car.position.set(p.x+normal.x*lateral,.08,p.z+normal.z*lateral);car.rotation.y=Math.atan2(-tangent.x,-tangent.z)-steer*speed*.00065;
const off=Math.abs(lateral)>WIDTH*.34;if(off)speed*=Math.pow(.91,dt*60);
wheels.forEach(w=>{w.tire.rotation.x-=speed*dt*1.8;if(w.front)w.pivot.rotation.y=-steer*.42});
$("surface").textContent=off?"RUNOFF":"ASPHALT";$("speed").textContent=String(Math.round(Math.abs(speed)*3.6)).padStart(3,"0");$("gear").textContent="GEAR "+(speed<1?"N":Math.min(7,Math.floor(Math.abs(speed)/14)+1));$("time").textContent=fmt(elapsed);
}
const offset=new THREE.Vector3(0,camMode===2?3:6.3,camMode===2?8.5:13).applyAxisAngle(new THREE.Vector3(0,1,0),car.rotation.y);const camPos=car.position.clone().add(offset);if(camMode===1)camPos.add(new THREE.Vector3(0,11,0));camera.position.lerp(camPos,1-Math.pow(.001,dt));camera.lookAt(car.position.clone().add(new THREE.Vector3(0,1,0)));renderer.render(scene,camera)}
car.position.copy(point(0));car.rotation.y=Math.PI/2;camera.position.set(175,9,12);camera.lookAt(car.position);requestAnimationFrame(frame);
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))});