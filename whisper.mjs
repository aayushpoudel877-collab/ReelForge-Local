import {installWhisperCpp, downloadWhisperModel, transcribe, toCaptions} from '@remotion/install-whisper-cpp';
import {resolve} from 'node:path';
import {statSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const folder=resolve('whisper.cpp'), version='1.5.5', model='medium';
if(process.argv[2]==='setup'){
  await installWhisperCpp({to:folder,version});
  await downloadWhisperModel({folder,model,printOutput:true});
  if(statSync(resolve(folder,'ggml-medium.bin')).size<1500000000) throw Error('Incomplete Whisper download');
} else {
  const stem=resolve('../out','captions-'+Date.now());
  const inputPath=stem+'.wav';
  execFileSync('ffmpeg',['-n','-i',resolve(process.argv[2]),'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le',inputPath],{stdio:'inherit'});
  const result=await transcribe({inputPath,whisperPath:folder,whisperCppVersion:version,model,language:'auto',tokenLevelTimestamps:true,splitOnWord:true,tokensPerItem:1});
  const {captions}=toCaptions({whisperCppOutput:result});
  writeFileSync(stem+'.json',JSON.stringify(captions,null,2));
  console.log(stem+'.json');
}
