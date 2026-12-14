import { MAX_FRAME_REQUEST_BYTES, type VideoInput, type ShoulderAIDraft } from "./shoulder-analysis-types";

export type FramePlan={time:number;width:number;height:number;area:{x:number;y:number;width:number;height:number}};

export async function inspectVideo(video:HTMLVideoElement, input:VideoInput, endpoint:string,
  seek:(time:number)=>Promise<void>,progress?:(message:string)=>void,signal?:AbortSignal):Promise<ShoulderAIDraft>{
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("No se pueden preparar las imágenes.");
  const images:string[]=[];
  let token:string|undefined;
  const tooBig=()=>new Error("El fragmento requiere demasiadas imágenes. Recórtalo o revísalo manualmente.");
  try{
    for(let i=0;i<5;i++){
      progress?.(i?"Astra está revisando el movimiento…":"Astra está seleccionando los tramos del vídeo…");
      const body=JSON.stringify({mode:"astra",testId:input.testId,videoId:input.videoId,uploadedAt:input.uploadedAt,
        duration:video.duration,width:video.videoWidth,height:video.videoHeight,images,token});
      const bytes=new TextEncoder().encode(body).length;
      if(bytes>MAX_FRAME_REQUEST_BYTES)throw tooBig();
      const res=await fetch(endpoint,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},signal,body});
      const result=await res.json().catch(()=>null);
      if(!res.ok)throw new Error(result?.error||"No se pudo analizar el vídeo.");
      if(result?.draft)return result.draft;
      const plans:FramePlan[]=result?.plans;
      if(!Array.isArray(plans)||!plans.length||!result.token||images.length+plans.length>100)throw tooBig();
      token=result.token;
      let budget=MAX_FRAME_REQUEST_BYTES-bytes-token!.length-16000;
      for(const [index,plan] of plans.entries()){
        if(signal?.aborted)throw new Error("Análisis cancelado.");
        const {time,width,height,area}=plan;
        if(Math.abs(video.currentTime-time)>.0001)await seek(time);
        canvas.width=width;canvas.height=height;
        ctx.drawImage(video,area.x,area.y,area.width,area.height,0,0,width,height);
        const limit=Math.min(450000,Math.floor(budget/Math.max(plans.length-index,i===0?70-index:1)));
        let image="";
        for(const quality of [.84,.7,.54,.4,.3]){
          image=canvas.toDataURL("image/jpeg",quality).split(",")[1];
          if(image&&image.length<=limit)break;
        }
        if(!image||image.length>limit)throw tooBig();
        images.push(image);budget-=image.length;
      }
    }
    throw new Error("Astra no ha completado la revisión.");
  }finally{canvas.width=canvas.height=0;images.length=0}
}
