// Work on downsampled RGB images. Test several icon sizes without assuming a fixed stash grid.
function pixels(image, w, h) {
    const ctx = new OffscreenCanvas(w,h).getContext('2d', {willReadFrequently:true});
    ctx.fillStyle = '#120f0c';
    ctx.fillRect(0,0,w,h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image,0,0,w,h);
    return ctx.getImageData(0,0,w,h).data;
}
function template({image, id}) {
    const scale = 20 / Math.max(image.width,image.height);
    const w = Math.max(4,Math.round(image.width*scale)), h = Math.max(4,Math.round(image.height*scale));
    const p = pixels(image,w,h);
    image.close();
    const points = [];
    for(let i=0;i<p.length;i+=4) points.push({x:i/4%w,y:Math.floor(i/4/w),r:p[i],g:p[i+1],b:p[i+2],light:p[i]+p[i+1]+p[i+2]});
    points.sort((a,b)=>b.light-a.light);
    // Start with bright, spatially separated samples for fast rejection.
    const probes=[];
    for(const a of points) {
        if(probes.length===6) break;
        if(probes.every(b=>(a.x-b.x)**2+(a.y-b.y)**2>=8)) probes.push(a);
    }
    return {w,h,points,probes,id,best:0};
}
function match(t,p,width,height,scale) {
    const {w,h,points,probes} = t;
    const offsets = points.map(a=>(a.y*width+a.x)*4);
    const anchors = probes.map(a=>(a.y*width+a.x)*4);
    const limit = (width-w)*4, first=anchors[0], light = probes[0].light*.57;
    for(let y=0;y<=height-h;y++) {
        const row=y*width*4;
        for(let j=row;j<=row+limit;j+=4) {
            const k=j+first;
            if(p[k]+p[k+1]+p[k+2]<light) continue;
            let error=0;
            for(let a=0;a<anchors.length;a++) {
                const q=j+anchors[a], b=probes[a];
                error+=Math.abs(p[q]-b.r)+Math.abs(p[q+1]-b.g)+Math.abs(p[q+2]-b.b);
                if(error>490) break;
            }
            if(error>490) continue;
            let dot=0,aa=0,bb=0,delta=0;
            // Compare both silhouette and colour, ignoring background brightness below 24.
            for(let n=0;n<points.length;n++) {
                const q=j+offsets[n], b=points[n];
                const r=Math.max(0,p[q]-24),g=Math.max(0,p[q+1]-24),u=Math.max(0,p[q+2]-24);
                const R=Math.max(0,b.r-24),G=Math.max(0,b.g-24),B=Math.max(0,b.b-24);
                dot+=r*R+g*G+u*B;
                aa+=r*r+g*g+u*u;
                bb+=R*R+G*G+B*B;
                delta+=Math.abs(r-R)+Math.abs(g-G)+Math.abs(u-B);
            }
            if(!bb || aa<bb*.32 || aa>bb*2.6) continue;
            const score=dot/Math.sqrt(aa*bb)-delta/(points.length*1200);
            if(score>t.best) {
                t.best=score;
                t.box=[(j-row)/4/scale,y/scale,w/scale,h/scale];
            }
        }
    }
}
self.onmessage=({data:{shot,icons}})=>{
    const patterns=icons.map(template);
    for(let size=30;size<=Math.min(320,Math.max(shot.width,shot.height));size*=1.11) {
        const scale=20/size, w=Math.round(shot.width*scale),h=Math.round(shot.height*scale);
        if(!w||!h) break;
        const p=pixels(shot,w,h);
        for(const t of patterns) match(t,p,w,h,scale);
    }
    shot.close();
    const found=[];
    for(const {id,best,box} of patterns.sort((a,b)=>b.best-a.best)) {
        if(best<.865) continue;
        const [x,y,w,h]=box;
        if(found.some(({box:[X,Y,W,H]})=>Math.abs(x+w/2-X-W/2)<.35*Math.min(w,W) && Math.abs(y+h/2-Y-H/2)<.35*Math.min(h,H))) continue;
        found.push({id,box,best});
    }
    self.postMessage(found);
};
