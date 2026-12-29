// Walkable map: villagers get full routes, enemies follow a flow field around walls to the player.
import {boxes,circles,isWet} from './world.js';
const X0=-150,Z0=-125,N=300,M=270,{hypot,floor,abs,cos,sin,min,max,round}=Math;
export class Nav{
  constructor(Y){this.Y=Y;this.b=new Uint8Array(N*M);this.build()}
  build(){const b=this.b;b.fill(0);const mark=(x,z,r)=>{for(let j=floor(z-r-Z0);j<=z+r-Z0+1;j++)for(let i=floor(x-r-X0);i<=x+r-X0+1;i++)if(i>=0&&j>=0&&i<N&&j<M&&hypot(i+X0-x,j+Z0-z)<r)b[j*N+i]=1};
    for(const c of circles)mark(c.x,c.z,c.r+.5);
    for(const o of boxes){const c=cos(o.ry),s=sin(o.ry),R=hypot(o.w,o.d)+1;for(let j=floor(o.z-R-Z0);j<=o.z+R-Z0;j++)for(let i=floor(o.x-R-X0);i<=o.x+R-X0;i++){if(i<0||j<0||i>=N||j>=M)continue;const dx=i+X0-o.x,dz=j+Z0-o.z;if(abs(dx*c-dz*s)<o.w+.55&&abs(dx*s+dz*c)<o.d+.55)b[j*N+i]=1}}
    for(let j=0;j<M;j++)for(let i=0;i<N;i++){const z=j+Z0;if(isWet(i+X0,z,this.Y(i+X0,z)))b[j*N+i]=1}}
  id(x,z){return max(0,min(M-1,round(z-Z0)))*N+max(0,min(N-1,round(x-X0)))}
  free(x,z){return!this.b[this.id(x,z)]}
  near(x,z){let k=this.id(x,z);if(!this.b[k])return k;const i=k%N,j=k/N|0;for(let r=1;r<9;r++)for(let a=-r;a<=r;a++)for(const[p,q]of[[i+a,j-r],[i+a,j+r],[i-r,j+a],[i+r,j+a]])if(p>=0&&q>=0&&p<N&&q<M&&!this.b[q*N+p])return q*N+p;return k}
  clear(x,z,X,Z){const d=hypot(X-x,Z-z),n=Math.ceil(d/.7);for(let i=1;i<n;i++)if(!this.free(x+(X-x)*i/n,z+(Z-z)*i/n))return false;return true}
  // A* with a bucket queue, then pulled tight
  path(x,z,X,Z){const s=this.near(x,z),g=this.near(X,Z),gi=g%N,gj=g/N|0;this.G??=new Float32Array(N*M);this.S??=new Uint32Array(N*M);this.R??=new Int32Array(N*M);const G=this.G,S=this.S,B_=this.R,st=this.st=(this.st||0)+1,F=[],O=[];G[s]=0;S[s]=st;B_[s]=-1;
    const push=(f,k)=>{let i=O.length;O.push(k);F.push(f);while(i){const p=(i-1)>>1;if(F[p]<=f)break;O[i]=O[p];F[i]=F[p];O[p]=k;F[p]=f;i=p}},pop=()=>{const t=O[0],l=O.pop(),lf=F.pop(),L=O.length;if(L){let i=0;for(;;){let c=2*i+1;if(c>=L)break;if(c+1<L&&F[c+1]<F[c])c++;if(F[c]>=lf)break;O[i]=O[c];F[i]=F[c];i=c}O[i]=l;F[i]=lf}return t};push(0,s);
    let n=0,ok=s==g;while(O.length&&n++<60000){const k=pop();if(k==g){ok=true;break}const i=k%N,j=k/N|0,c=G[k];for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){if(!a&&!b)continue;const p=i+a,q=j+b;if(p<0||q<0||p>=N||q>=M)continue;const m=q*N+p;if(this.b[m]||a&&b&&(this.b[j*N+p]||this.b[q*N+i]))continue;const d=c+(a&&b?1.414:1);if(S[m]!=st||d<G[m]-1e-4){G[m]=d;S[m]=st;B_[m]=k;push(d+hypot(p-gi,q-gj)*1.001,m)}}}
    if(!ok)return[[X,Z]];const L=[];for(let k=g;k>=0;k=B_[k])L.push([k%N+X0,(k/N|0)+Z0]);L.reverse();const R=[L[0]];let i=0;while(i<L.length-1){let j=min(L.length-1,i+45);while(j>i+1&&!this.clear(...L[i],...L[j]))j--;R.push(L[j]);i=j}return R}
  // distance field from a target over a local window
  flow(x,z){const s=this.near(x,z),D=this.D??=new Uint16Array(N*M);D.fill(65535);D[s]=0;let q=[s],d=0;const si=s%N,sj=s/N|0;while(q.length&&d<75){const n=[];d++;for(const k of q){const i=k%N,j=k/N|0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const p=i+a,r=j+b;if(p<0||r<0||p>=N||r>=M)continue;const m=r*N+p;if(!this.b[m]&&D[m]>d){D[m]=d;n.push(m)}}}q=n}this.fx=x;this.fz=z}
  dir(x,z,X,Z){if(this.clear(x,z,X,Z))return Math.atan2(X-x,Z-z);const k=this.near(x,z),i=k%N,j=k/N|0,D=this.D;if(!D)return Math.atan2(X-x,Z-z);let b=D[k],bi=i,bj=j;for(let a=-2;a<3;a++)for(let c=-2;c<3;c++){const p=i+a,q=j+c;if(p<0||q<0||p>=N||q>=M)continue;const v=D[q*N+p];if(v<b&&this.clear(x,z,p+X0,q+Z0)){b=v;bi=p;bj=q}}return bi==i&&bj==j?Math.atan2(X-x,Z-z):Math.atan2(bi+X0-x,bj+Z0-z)}
}
