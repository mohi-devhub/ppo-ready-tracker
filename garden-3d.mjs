import * as T from "./assets/three.mjs";

export function growIsland(canvas, hits) {
  const gl = canvas.getContext("webgl2",{alpha:true,antialias:true,failIfMajorPerformanceCaveat:true});
  if(!gl) return null;
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  const scene=new T.Scene(), group=new T.Group();
  scene.add(group);
  const camera=new T.OrthographicCamera(-6,6,3,-3,.01,60);
  camera.position.set(2.5,7,13);
  camera.lookAt(0,.5,0);
  scene.add(new T.HemisphereLight(0xfffbee,0xdcd4ff,1.95));
  const sun=new T.DirectionalLight(0xffefd3,2.05);
  sun.position.set(-5,9,4);
  scene.add(sun);

  const geometry={
    earth:new T.CylinderGeometry(1, .89, 1, 30), stone:new T.IcosahedronGeometry(1,1),
    plank:new T.BoxGeometry(1,1,1), bush:new T.IcosahedronGeometry(1,0),
    pine:new T.CylinderGeometry(.06,1,1,9),
  };
  const material=new T.MeshLambertMaterial({flatShading:true});
  const shapes={};
  const temp=new T.Object3D();
  const part=(type,tint,x,y,z,sx,sy,sz,angle=0)=>{
    temp.position.set(x,y,z);temp.scale.set(sx,sy,sz);
    temp.rotation.set(0,0,angle);temp.updateMatrix();
    (shapes[type]??=[]).push([temp.matrix.clone(),new T.Color(tint)]);
  };
  const ball=(...args)=>part("stone",...args);
  part("earth",0xae7351,0,-.42,0,4.05,.75,2.73);
  part("earth",0x91c657,0,0,0,4.13,.32,2.77);
  ball(0xa6cd58,-1.3,.2,-.74,2.15,.48,1.44);
  ball(0xd1be72,1.5,.15,.54,1.72,.14,1.34);
  ball(0x40b7df,1.5,.20,.54,1.57,.13,1.20);
  for(let i=0;i<5;i++) ball(0xaffafa,.96+.41*i,.323,.43+Math.sin(i*7)*.32,.15,.018,.04);
  for(let i=0;i<8;i++) {
    const x=.12+i*.315;
    part("plank",i%2?0xd88952:0xe9af67,x,.51+.15*Math.sin(i*.45),.94,.29,.12,.60);
    if(i===0||i===7)part("earth",0x815437,x,.44,.94,.1,.78,.10);
  }
  for(let i=0;i<3;i++) {
    const x=1.1+i*.80, z=-1.39+.4*i, height=[1.7,2.28,1.32][i];
    part("earth",0x765036,x,.58,z,.095,.94,.095);
    for(let j=0;j<3;j++)part("pine",[0x24785a,0x419853,0x7abc4e][j],x,.56+height*(.3+j*.25),z,.64-j*.115,height*.62,.64-j*.115);
  }
  const size=.46+.55*Math.min(1,hits/28);
  part("earth",0x704333,-1.55,.6+size*.6,-.58,.24*size,1.72*size,.22*size);
  for(let i=0;i<6;i++){
    const a=i*2.4;
    ball([0x4d984a,0x79b639,0xb2d645,0x69ac39,0x88c438,0xc1db4b][i],
      -1.55+Math.cos(a)*size*.71, .8+size*(1.09+i*.21),-.58+Math.sin(a)*size*.56,
      size*.88,size*.91,size*.88);
  }
  for(let i=0;i<Math.min(9,Math.floor(hits/5));i++){
    const a=2.2*i;
    ball(0xf97539,-1.55+Math.cos(a)*size,.85+size*(1.55+Math.sin(a)*.62),.48,.145,.15,.15);
  }
  for(let i=0;i<14;i++){
    const a=i*1.39;
    part("bush",i%2?0x629e4b:0x9fbe45,3.55*Math.cos(a),.27,2.12*Math.sin(a),.32,.36,.24);
  }
  let seed=391;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<Math.min(100,hits);i++) {
    let x,z;
    do {x=rand()*7-3.5;z=rand()*4.3-2.1;}
    while ((x*x/14+z*z/5.6>1) || (x>-.15 && x<3.1 && z>-.8 && z<1.94));
    const y=.18+Math.max(0,.48-((x+1.3)**2*.13+(z+.74)**2*.27));
    const height=.27+rand()*.33;
    part("earth",0x4f8c24,x,y+height/2,z,.028,height,.028);
    const colour=[0xfa704f,0xffc229,0xffa1bc,0xe1b2fc,0xffffed][i%5];
    for(let k=0;k<5;k++)part("bush",colour,x+.096*Math.cos(k*1.257),y+height+.096*Math.sin(k*1.257),z,.084,.092,.086);
    ball(0xffd349,x,y+height,z+.072,.062,.066,.055);
  }
  const meshes=[];
  for(const [key,items] of Object.entries(shapes)) {
    const mesh=new T.InstancedMesh(geometry[key],material,items.length);
    items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
    group.add(mesh);meshes.push(mesh);
  }
  let prev=-Infinity,rotation=0,running=false;
  const resize=new ResizeObserver(()=>{
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if(!w||!h)return;
    const scale=Math.max(3.4,4.5*h/w);
    camera.top=scale;camera.bottom=-scale;
    camera.left=-scale*w/h;camera.right=scale*w/h;camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
  });
  resize.observe(canvas);
  canvas.onpointermove=e=>{rotation=(e.offsetX/canvas.clientWidth-.5)*.55;};
  canvas.onpointerleave=()=>{rotation=0;};
  const draw=time=>{
    if(time-prev < 1000/60-.15)return;
    prev=time;
    group.rotation.y+=(rotation+.06*Math.sin(time/3250)-group.rotation.y)*.075;
    group.position.y=.035*Math.sin(time/1500);
    renderer.render(scene,camera);
    canvas.dataset.ready="";
  };
  return {
    pause(stop) {
      if(running===!stop)return;
      running=!stop;renderer.setAnimationLoop(stop?null:draw);
    },
    dispose() {
      renderer.setAnimationLoop(null);resize.disconnect();
      meshes.forEach(m=>m.dispose());
      Object.values(geometry).forEach(g=>g.dispose());
      material.dispose();renderer.dispose();renderer.forceContextLoss();
    }
  };
}
