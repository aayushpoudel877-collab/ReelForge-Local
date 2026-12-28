// FFmpeg input zero is the canvas stream during export.
function mix(clips,offset=0){
  let inputs=[],filters=[],labels=[]
  for(const c of clips){
    if(!c.audio || !c.volume) continue
    for(const k of ['start','length','from','speed','volume','fade'])
      if(!Number.isFinite(c[k])||c[k]<0) throw Error('Invalid '+k)
    if(c.speed<0.25||c.speed>4) throw Error('Speed outside range')
    const i=labels.length, fade=Math.min(c.fade,c.length/2)
    inputs.push('-ss',String(c.from),'-t',String(c.length*c.speed),'-i',c.path)
    let rate=Math.sqrt(c.speed)
    let chain=['asetpts=PTS-STARTPTS','atempo='+rate,'atempo='+rate,'volume='+c.volume]
    if(fade)chain.push('afade=t=in:d='+fade,'afade=t=out:st='+(c.length-fade)+':d='+fade)
    chain.push('adelay='+Math.round(c.start*1000)+':all=1')
    filters.push('['+(offset+i)+':a:0]'+chain.join(',')+'[a'+i+']')
    labels.push('[a'+i+']')
  }
  if(!labels.length)return []
  filters.push(labels.join('')+'amix=inputs='+labels.length+':normalize=0,alimiter=limit=0.97:latency=1,apad[out]')
  return [...inputs,'-filter_complex',filters.join(';'),'-map','[out]']
}
module.exports=mix
