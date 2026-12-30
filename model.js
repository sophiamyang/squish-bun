import * as T from './three.module.min.js'
const {PI,sin,cos,exp,pow,sqrt,abs}=Math
export const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v))
function smooth(a,b,t){t=clamp((t-a)/(b-a));return t*t*(3-2*t)}
const vertexShader=`
attribute float shade;
varying vec3 N,P;
varying float ao;
void main(){
 N=normal; P=position;
 ao=shade;
 gl_Position=projectionMatrix * modelViewMatrix*vec4(position,1.);
}`
const fragmentShader=`
varying vec3 N,P;
varying float ao;
uniform sampler2D lightDepth;
uniform mat4 lightSpace;
float highlight(vec3 n,vec3 dir,float tightness){
 return pow(max(dot(n,normalize(dir)),0.),tightness);
}
// Filter the depth from the softbox so a raised fold shades its neighbor.
float softness(vec3 p, vec3 n){
 vec3 loc=(lightSpace * vec4(p+n*.017,1.)).xyz*.5+.5;
 float shade=0.;
 vec2 offset=vec2(.0018,0.);
 for(int i=0;i<14;i++){
   float depth=texture2D(lightDepth,loc.xy+offset).r;
   shade+=smoothstep(.0008,.028,loc.z-depth);
   offset=mat2(-.73737,.67549,-.67549,-.73737)*offset*(1.+1./float(i+2));
 }
 return shade/14.;
}
void main(){
 vec3 n=normalize(N),v=normalize(cameraPosition-P);
 vec3 light=normalize(vec3(-.69,.87,.54));
 float d=dot(n,light);
 float occlusion=softness(P,n);
 float diffuse=smoothstep(-.92,1.02,d)*(.99-occlusion*.54);
 float up=smoothstep(-1.,.9,P.y);
 float fresnel=pow(1.-clamp(dot(n,v),0.,1.),2.7);
 vec3 color=mix(vec3(.704,.243,.333),vec3(1.052,.766,.804),diffuse);
 // Warm bounce from the tabletop, rose scatter inside folds, cool edge light.
 color+=vec3(.139,.067,.103)*(up*.64+.36);
 color+=vec3(.16,.091,.105)*max(n.x,0.)*(.54+.46*up);
 color-=vec3(.135,.11,.095)*smoothstep(.24,1.,-P.y);
 color+=vec3(.188,.152,.115)*max(-n.y,0.)*smoothstep(.14,.96,-P.y);
 color*=mix(vec3(.60,.39,.46),vec3(1.),ao);
 color+=vec3(.19,.14,.117)*fresnel;
 vec3 r=reflect(-v,n);
 float sheen=.26*highlight(r,vec3(-.68,.67,.38),3.)
            +.19*highlight(r,vec3(-.68,.67,.38),14.)
            +.48*highlight(r,vec3(.67,.62,-.59),7.)
            +.21*highlight(r,vec3(.67,.62,-.59),27.)
            +.23*highlight(r,vec3(-.94,.18,-.64),10.);
 // A blurred studio window reflection travels across the curved surface.
 vec3 axis=normalize(vec3(-.7,.72,.17));
 vec3 tangent=normalize(cross(axis,vec3(0.,1.,0.)));
 vec2 pane=vec2(dot(r,tangent),dot(r,cross(tangent,axis)));
 float windowLight=(1.-smoothstep(.11,.38,abs(pane.x)))*(1.-smoothstep(.18,.47,abs(pane.y)))*max(dot(r,axis),0.);
 sheen+=.27*windowLight;
 color+=vec3(.95,.977,1.)*sheen*(1.-color*.77)*ao*(1.-.8*occlusion);
 color+=vec3(.088,.081,.086)*highlight(n,vec3(.73,.61,.03),25.);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 gl_FragColor=vec4(color+(grain-.5)*.014,1.);
}`
export function makeBun(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
 const camera=new T.PerspectiveCamera(2*Math.atan(1.5/5.6)*180/PI,1,.1,12)
 camera.position.z=5.7
 const scene=new T.Scene(), geometry=new T.BufferGeometry()
 const compact=matchMedia('(pointer:coarse)').matches
 const columns=compact?216:288,rows=compact?110:140,count=(rows+1)*columns
 const points=new Float32Array(count*3),base=new Float32Array(count*3),rest=new Float32Array(count*3)
 const shades=new Float32Array(count),baked=new Float32Array(count),faces=[]
 for(let j=0;j<=rows;j++){
   let p=(j/rows)*PI,r=sin(p),h=cos(p)
   for(let i=0;i<columns;i++){
     const index=j*columns+i, a=2*PI*i/columns
     // Twisting seams gather near the crown. Each pleat has its own length and depth.
     const theta=a-.47*p-.24*sin(p*3.65)+.08*sin(a*3+.8)+.032*cos(a*5+p*2)
     const w=theta*12
     const end=1.62+.14*sin(5*a+1.1)+.07*sin(3*a)
     const gather=smooth(.03,.33,p)*(1-smooth(.52,end,p))
     const valley=pow(.5+.5*cos(w),2.75+3*smooth(.35,1.55,p))
     const roll=sin(w+.45)*.5+.5
     const strength=gather*(.95+.13*sin(a*4+.6))
     const dent=strength*(valley*.096+roll*.046)
     let radius=r*(1-.033*h)*(1+.006*sin(a*3+p*4)+.007*cos(a*2)) - dent*r
     let y=.867*h-.045*r*r-dent*(.55+.45*h)
     // A shallow pucker and puckered lip at the closed tip.
     y+=.034*exp(-((p-.13)**2)/.008)-.049*exp(-p*p/.007)
     if(h<-.53)y+=.115*((-h-.53)/.47)**2
     let offset=.041*exp(-p*p*2)
     base[3*index]=radius*cos(a)+offset
     base[3*index+1]=y+.006*r*sin(3*a+.7)
     base[3*index+2]=radius*sin(a)
     baked[index]=1-strength*(.395*valley+.067*roll)-.36*exp(-p*p/.027)
     const k=j*columns+(i+1)%columns
     if(j<rows)faces.push(index,k,index+columns,k,k+columns,index+columns)
   }
 }
 geometry.setAttribute('position',new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage))
 geometry.setAttribute('shade',new T.BufferAttribute(shades,1).setUsage(T.DynamicDrawUsage))
 geometry.setIndex(faces)
 const lightCamera=new T.OrthographicCamera(-1.75,1.75,1.75,-1.75,.1,8)
 lightCamera.position.set(-.69,.87,.54).normalize().multiplyScalar(4)
 lightCamera.lookAt(0,0,0)
 lightCamera.updateMatrixWorld()
 const lightSpace=new T.Matrix4().multiplyMatrices(lightCamera.projectionMatrix,lightCamera.matrixWorldInverse)
 const target=new T.WebGLRenderTarget(768,768,{depthTexture:new T.DepthTexture(768,768)})
 const depth=new T.MeshDepthMaterial()
 const uniforms={lightSpace:{value:lightSpace},lightDepth:{value:target.depthTexture}}
 const mesh=new T.Mesh(geometry,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms}))
 mesh.frustumCulled=false
 scene.add(mesh)
 // Keep the bun centered. Both edges compress around the hand's grip.
 const rotation=new T.Matrix4().makeRotationX(.84).multiply(new T.Matrix4().makeRotationY(.21))
 for(let i=0;i<base.length;i+=3){
  const v=new T.Vector3().fromArray(base,i).applyMatrix4(rotation)
  v.toArray(rest,i)
 }
 function draw(presses,power,squeeze,tilt,stretch){
  const scale=(1+.091*power)*(1-.30*squeeze+stretch)
  const height=(1-.162*power)*(1-.055*squeeze)/sqrt(1+stretch)
  const moveY=-.085*power-.026*squeeze
  for(let i=0,k=0;i<count;i++,k+=3){
   const x=rest[k],y=rest[k+1],z=rest[k+2]
   const compress=1-.24*squeeze*exp(-y*y*6)
   const X=x*scale*compress+tilt*y
   const Y=y*height*(1+.10*squeeze*x*x)+moveY
   const Z=z*(1+.075*power+.245*squeeze)/sqrt(1+stretch)
   let depth=0,dragX=0,dragY=0,dim=0
   // The thumb leaves a broad dimple as the sides fold inward.
   if(squeeze>.001&&z>0){
     const dx=x-.075,dy=y+.035
     const f=squeeze*exp(-6.2*(dx*dx+dy*dy))*smooth(0,.51,z)
     depth=f*1.65
     dragX=-.19*f*dx
     dragY=-.19*f*dy
     dim=f
   }
   // Project the undeformed surface into the same coordinate system as fingertips.
   const perspective=5.6/(5.7-Z),sx=X*perspective,sy=Y*perspective
   for(let j=0;j<presses.length;j++){
    const t=presses[j],dx=sx-t.x,dy=sy-t.y
    const q=(dx*dx+dy*dy)*t.width
    if(q>7.5||z<-.32)continue
    const f=t.amount*exp(-q)*smooth(-.32,.43,z)
    depth+=f*(1+.36*q)
    dim+=f
    dragX+=f*(t.dx-.13*dx);dragY+=f*(t.dy-.13*dy)
   }
   const bend=1.24*Math.tanh(depth*.89)
   points[k]=X+dragX*.8
   points[k+1]=Y+dragY*.8
   points[k+2]=Z-bend*(.41+.31*clamp(z))
   shades[i]=baked[i]*(1-.37*clamp(dim))
  }
  geometry.attributes.shade.needsUpdate=true
  geometry.attributes.position.needsUpdate=true
  geometry.computeVertexNormals()
  scene.overrideMaterial=depth
  renderer.setRenderTarget(target)
  renderer.render(scene,lightCamera)
  scene.overrideMaterial=null
  renderer.setRenderTarget(null)
  renderer.render(scene,camera)
 }
 function resize(){
  const size=Math.min(compact?1152:1600,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2.25)))
  renderer.setSize(size,size,false)
 }
 return {draw,resize}
}
