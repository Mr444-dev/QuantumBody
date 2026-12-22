import * as T from 'three'
import {OrbitControls} from './OrbitControls.js'

const el = id => document.getElementById(id)
const stage = el('stage'), world = new T.Scene()
const camera = new T.PerspectiveCamera(42,1,.1,180)
const renderer = new T.WebGLRenderer({antialias:true,alpha:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
stage.append(renderer.domElement)
const controls = new OrbitControls(camera,renderer.domElement)
controls.maxPolarAngle = Math.PI*.49
controls.enableDamping = true
controls.minDistance=3
controls.maxDistance=72
const key = new T.DirectionalLight(0xfff1de,3.8)
key.position.set(6,14,8)
const rim = new T.DirectionalLight(0x71bfff,4)
rim.position.set(-5,5,-12)
world.add(key,rim,new T.HemisphereLight(0xd0eaff,0x263850,1.7),new T.GridHelper(48,48,0x5886b5,0x2a4664))
new ResizeObserver(()=>{
  camera.aspect=stage.clientWidth/stage.clientHeight
  camera.updateProjectionMatrix()
  renderer.setSize(stage.clientWidth,stage.clientHeight,false)
  reset()
}).observe(stage)
let data, mesh, playing=false, time=0, last=0, live=false, request=0
function reset(){
  const name=data?.scene || 'swarm'
  const [radius,y]=name==='swarm'?[13,5]:name==='stack'?[5.6,2.4]:[13,10]
  controls.target.set(0,y,0)
  camera.position.copy(new T.Vector3(.68,.46,1).normalize()
    .multiplyScalar(radius*(camera.aspect>1.3?2.45:3.1)/Math.min(1,camera.aspect)).add(controls.target))
  controls.update()
}
el('reset').onclick=reset
const target=new T.Object3D(),q=new T.Quaternion(),v=new T.Vector3()
function draw(now){
  requestAnimationFrame(draw)
  if(playing) time=(time+Math.min(now-last,100)*Number(el('speed').value)/1000)%5
  last=now
  controls.update()
  if(!data || el('run').disabled)return
  const idx=Math.min(60,time*12), a=data.frames[Math.floor(idx)], b=data.frames[Math.ceil(idx)]
  const t=idx%1
  for(let i=1;i<data.bodies.length;i++){
    const p=a.poses[i],next=b.poses[i]
    target.position.fromArray(p).lerp(v.fromArray(next),t)
    target.quaternion.fromArray(p,3).slerp(q.fromArray(next,3),t)
    target.scale.fromArray(data.bodies[i].size)
    target.updateMatrix()
    mesh.setMatrixAt(i-1,target.matrix)
  }
  mesh.instanceMatrix.needsUpdate=true
  renderer.render(world,camera)
  el('clock').value=time.toFixed(2)+' s'
  el('seek').value=Math.round(time*1000)
}
requestAnimationFrame(draw)
function play(on){
  playing=on
  el('play').textContent=on?'Pause':'Play'
}
el('play').onclick=()=>play(!playing)
el('seek').oninput=e=>{play(false);time=Number(e.target.value)/1000}
function profile(m){
  el('latency').replaceChildren()
  for(const p of [50,95,99]){
    const cell=document.createElement('div')
    cell.textContent='P'+p+' · ms'
    const n=document.createElement('strong')
    n.textContent=m['step_ms_p'+p].toFixed(3)
    cell.append(n)
    el('latency').append(cell)
  }
  const total=Object.values(m.phase_ms_total).reduce((a,b)=>a+b,0)
  el('phases').replaceChildren()
  for(const [name,value] of Object.entries(m.phase_ms_total)){
    const row=document.createElement('div')
    const share=value/total*100
    row.innerHTML='<div class="stat"><label></label><span></span></div><div class="track"><div></div></div>'
    row.querySelector('label').textContent=name[0].toUpperCase()+name.slice(1)
    row.querySelector('span').textContent=value.toFixed(2)+' ms · '+share.toFixed(1)+'%'
    const bar=row.querySelector('.track div')
    bar.style.width=share+'%'
    if(share>40) bar.style.background='#63efda'
    el('phases').append(row)
  }
  el('details').textContent=m.steps+' steps · '+m.workers+' thread(s) · '+m.warm_hits.toLocaleString('en')+' warm starts'
  URL.revokeObjectURL(el('export').href)
  el('export').href=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:'application/json'}))
}
function show(replay,metrics){
  data=replay
  time=0
  if(mesh){world.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()}
  mesh=new T.InstancedMesh(data.scene==='stack'?new T.BoxGeometry(2,2,2):new T.SphereGeometry(1,24,16),
    new T.MeshStandardMaterial({roughness:.32,metalness:.28}),data.bodies.length-1)
  mesh.frustumCulled=false
  const colors=['#4285ff','#49ded2','#a68cff','#ffab5e']
  for(let i=0;i<mesh.count;i++) mesh.setColorAt(i,new T.Color(colors[Math.floor(4*i/mesh.count)]))
  world.add(mesh)
  el('title').textContent=el('scene').selectedOptions[0].text
  el('count').textContent=mesh.count+' DYNAMIC · 120 Hz'
  profile(metrics)
  reset()
  play(!matchMedia('(prefers-reduced-motion: reduce)').matches)
}
async function json(url,opts){
  const res=await fetch(url,opts)
  if(!res.ok)throw Error('Request failed ('+res.status+')')
  return res.json()
}
async function load(){
  const name=el('scene').value, version=++request
  try{
    const pair=await Promise.all([json(name+'.json'),json(name+'.metrics.json')])
    if(version!==request)return
    show(...pair)
    el('message').textContent='Recorded run · 61 poses per body. Playback interpolates samples. Phase totals cover 600 steps.'
  }catch(e){el('message').textContent=e.message}
}
el('scene').onchange=load
async function historyList(){
  const list=await json('/api/runs')
  live=true
  el('live').hidden=false
  el('historyTitle').textContent='Run history · select to restore settings'
  el('history').replaceChildren()
  if(!list.length) el('history').textContent='Run a simulation to store its measurements.'
  for(const {id,metrics:m} of list){
    const button=document.createElement('button')
    button.textContent='#'+id+' / '+m.scene+' · '+m.workers+'T'
    const line=document.createElement('small')
    line.textContent='P95 '+m.step_ms_p95+' ms'
    button.append(line)
    button.onclick=()=>{
      el('scene').value=m.scene
      el('threads').value=m.workers
      el('warm').checked=m.persistent
      load()
    }
    el('history').append(button)
  }
}
el('run').onclick=async()=>{
  const version=++request
  el('run').disabled=true
  play(false)
  el('message').textContent='Solving 600 steps…'
  try{
    const spec={scene:el('scene').value,workers:Number(el('threads').value),persistent:el('warm').checked}
    const result=await json('/api/runs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(spec)})
    if(request===version){
      show(result.replay,result.metrics)
      el('message').textContent='Run #'+result.id+' · Saved to PostgreSQL. Phase totals cover 600 steps.'
    }
    await historyList()
  }catch(e){el('message').textContent=e.message}
  finally{el('run').disabled=false}
}
load()
try{
  if(location.hostname.endsWith('.github.io')) throw Error('Static host')
  await historyList()
}catch{
  for(const option of el('scene').options){
    const button=document.createElement('button')
    button.textContent=option.text
    button.onclick=()=>{el('scene').value=option.value;load()}
    el('history').append(button)
  }
}
el('status').textContent=live?'● LOCAL API':'● REPLAY MODE'
