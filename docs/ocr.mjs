import {interpret,linesFromTSV,mergeReads} from './parse.mjs';
import {getSquads,nameSheet,namesFromTSV,assignSquads} from './squad.mjs';
const base=new URL('ocr/',document.baseURI).href;
function prepare(img){
 const scale=Math.min(2.3,2200/img.naturalWidth,1850/img.naturalHeight,Math.sqrt(3100000/(img.naturalWidth*img.naturalHeight)));
 const c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
 return c;
}
function highContrast(c){
 const ctx=c.getContext('2d'), pixels=ctx.getImageData(0,0,c.width,c.height),data=pixels.data;
 let avg=0;
 for(let i=0;i<data.length;i+=4)avg+=data[i]*.299+data[i+1]*.587+data[i+2]*.114;
 const dark=avg*4/data.length<149;
 for(let i=0;i<data.length;i+=4){
  const v=data[i]*.299+data[i+1]*.587+data[i+2]*.114;
  data[i]=data[i+1]=data[i+2]=dark?(v>155?0:255):(v>140?255:0);
 }
 ctx.putImageData(pixels,0,0);
}
const timed=(p,ms,signal)=>new Promise((resolve,reject)=>{
 const cancel=()=>reject(new Error('Batal'));
 const timer=setTimeout(()=>reject(new Error('Waktu habis')),ms);
 if(signal.aborted)cancel();
 signal.addEventListener('abort',cancel,{once:true});
 p.then(resolve,reject).finally(()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);});
});
function detectGrid(img){
 if(img.naturalWidth/img.naturalHeight<1.45)return null;
 const scale=Math.min(1,2560/img.naturalWidth);
 const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*scale);c.height=Math.round(img.naturalHeight*scale);
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,c.width,c.height);
 const frame=ctx.getImageData(0,0,c.width,c.height);
 c.width=c.height=1;
 const squads=getSquads(frame);
 return squads?{frame,squads}:null;
}
function nameCanvas(grid,pass){
 const {pixels,width,height}=nameSheet(grid.frame,grid.squads,pass);
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d'),sheet=ctx.createImageData(width,height);
 for(let i=0;i<pixels.length;i++){
  sheet.data[4*i]=sheet.data[4*i+1]=sheet.data[4*i+2]=pixels[i];sheet.data[4*i+3]=255;
 }
 ctx.putImageData(sheet,0,0);return canvas;
}
export async function scanImages(files,teams,progress,signal){
 let worker,frac=0,baseProgress=0;
 const init=async()=>{
  const task=window.Tesseract.createWorker('eng',1,{
   workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',
   langPath:base,cacheMethod:'none',errorHandler:()=>{},
   logger:ev=>{if(ev.status==='recognizing text'&&!signal.aborted)progress(baseProgress+frac*ev.progress);}
  });
  let abandoned=false;
  task.then(w=>{if(abandoned)w.terminate();},()=>{});
  try{worker=await timed(task,35000,signal);}catch(err){abandoned=true;throw err;}
 };
 const out=[];
 try{
  for(let i=0;i<files.length;i++){
   const file=files[i];
   let success=0,reads=[],work=[];
   const grid=detectGrid(file.img);
   let canvas=grid?null:prepare(file.img);
   for(let pass=0;pass<2;pass++){
    baseProgress=(i+pass*.5)/files.length;frac=.5/files.length;
    if(grid)canvas=nameCanvas(grid,pass);else if(pass)highContrast(canvas);
    for(let attempt=0;attempt<2;attempt++){
     if(signal.aborted)throw new Error('Batal');
     try{
      progress(baseProgress,attempt?'Mencoba lagi…':!worker?'Memuat pemindai…':pass?'Memeriksa ulang…':'Membaca screenshot…',i);
      if(!worker)await init();
      progress(baseProgress,pass?'Memeriksa ulang…':'Membaca screenshot…',i);
      await timed(worker.setParameters({tessedit_pageseg_mode:pass&&!grid?'11':'6',preserve_interword_spaces:'1',user_defined_dpi:'220'}),5000,signal);
      const {data}=await timed(worker.recognize(canvas,{}, {text:true,tsv:true}),65000,signal);
      if(grid){
       reads.push(namesFromTSV(data.tsv,grid.squads.length*4));success++;break;
      }
      const lines=linesFromTSV(data.tsv);
      const cells=[];
      reads.push(interpret(lines,teams,cells));work.push({lines,cells});success++;
      break;
     }catch(err){
      if(worker)worker.terminate();worker=null;
      if(signal.aborted)throw err;
      if(!success&&attempt===1&&i===0)throw Error('Pemindai belum bisa membaca gambar setelah dua percobaan. Periksa koneksi, coba lagi atau gunakan Input Manual.');
     }
    }
   }
   if(grid&&reads.length){
    const rows=assignSquads(grid.squads,reads,teams);
    for(const r of rows){
     const squad=grid.squads[r.place-1],p=squad.players;
     const scale=file.img.naturalWidth/grid.frame.width;
     r.region={left:Math.round((p[0].x-squad.h*5)*scale),top:Math.round((p[0].y-squad.h*.34)*scale),
      width:Math.round((p[2].x+p[2].w-p[0].x+squad.h*9.5)*scale),height:Math.round((p[1].y-p[0].y+squad.h*2.32)*scale)};
     out.push({...r,source:i,hash:file.hash});
    }
    file.transcripts=reads.map(ocr=>grid.squads.map((s,k)=>'#'+s.place+'   '+s.players.map((p,j)=>(ocr[k*4+j]||'?')+' ('+(p.kills??'?')+')').join('  ·  ')).join('\n'));
    canvas.width=canvas.height=1;
    continue;
   }
   // Isolated digits can be dropped by the whole-image page segmentation.
   // Re-read only undetected kill cells, one at a time, on a padded background.
   if(worker&&work.some(w=>w.cells.length)&&reads.some(rs=>rs.some(r=>r.kills===''))){
    const checked=[];
    try{
     progress((i+.95)/files.length,'Memeriksa kolom kill…',i);
     await timed(worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'}),5000,signal);
     for(const task of work){
      for(const pos of task.cells){
       if(signal.aborted)throw Error();
       const {x,y,h,w,index}=pos;
       let found=checked.find(v=>Math.abs(v.x-x)<h*.8&&Math.abs(v.y-y)<h*.6);
       if(!found){
        const cell=document.createElement('canvas');
        cell.width=Math.round(w*44/h)+32;cell.height=105;
        const ctx=cell.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,cell.width,cell.height);
        ctx.drawImage(canvas,x-w/2,y-h*.9,w,h*1.8,16,13,cell.width-32,79);
        const {data}=await timed(worker.recognize(cell),10000,signal);
        found={x,y,value:data.text.trim(),confidence:data.confidence};checked.push(found);
       }
       if(/^\d{1,2}$/.test(found.value)&&found.confidence>=50)task.lines[index].rescan=+found.value;
      }
     }
     reads=work.map(({lines})=>interpret(lines,teams));
    }catch(err){if(signal.aborted)throw err;}
    finally{if(!signal.aborted)await timed(worker.setParameters({tessedit_char_whitelist:''}),5000,signal).catch(()=>{});}
   }
   file.transcripts=work.map(({lines})=>lines.map(l=>l.text).join('\n'));
   canvas.width=canvas.height=1;
   const merged=mergeReads(reads[0]||[],reads[1]||[]);
   if(!merged.length)merged.push({team:'',place:'',kills:'',reason:success?'Hasil belum terbaca. Isi sesuai gambar atau hapus baris ini.':'Scan gagal. Lengkapi manual.'});
   out.push(...merged.map(row=>({...row,source:i,hash:file.hash})));
  }
  return out;
 }finally{if(worker)worker.terminate();}
}
export async function example(match=1){
 const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=654;
 const c=canvas.getContext('2d');
 c.fillStyle='#17212e';c.fillRect(0,0,1440,654);
 const label=(text,x,y,size,color='#fff',align='left')=>{c.textAlign=align;c.fillStyle=color;c.font='bold '+size+'px Arial';c.fillText(text,x,y);};
 label('HASIL MATCH '+match,80,78,41,'#ff9a50');
 label('BATTLE ROYALE',1350,78,32,'#f5f7fa','right');
 const line=(arr,y,col,sz)=>arr.forEach((text,i)=>label(text,[150,367,880,1260][i],y,sz,col,i<1||i>1?'center':'left'));
 line(['RANK','NICKNAME','TEAM KILLS','DAMAGE'],172,'#ced7e3',34);
 const demo=match===2?[['Vortex','Axel',7,3810],['Falcon','Nara',9,4320],['Phoenix','Raka',4,2130],['Orion','Vino',3,2895]]:[['Phoenix','Raka',8,4290],['Orion','Vino',11,5370],['Vortex','Axel',6,3100],['Falcon','Nara',4,2600]];
 demo.forEach(([name,nick,k,d],i)=>{
  c.fillStyle=i%2?'#253142':'#313e50';c.fillRect(42,203+i*104,1356,94);
  line(['#'+(i+1),nick,''+k,''+d],265+i*104,'#fff',44);
 });
 const blob=await new Promise(res=>canvas.toBlob(res));
 return {file:new File([blob],'Contoh hasil match '+match+'.png',{type:'image/png'}),teams:demo.map(([name,nick])=>({name,nick}))};
}
