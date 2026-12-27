import {client} from './vision.mjs';
import {execFileSync} from 'node:child_process';
const ask=client(process.env.REEL_MODEL,process.env.REEL_PORT);
const card=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=256x256','-frames:v','1','-c:v','mjpeg','-f','image2pipe','pipe:1']);
const reply=await ask('Which primary color fills the picture?',[card.toString('base64')],{color:{type:'string',enum:['red','green','blue']}});
if(reply.color!=='blue')throw Error('Local vision test did not recognize the blue test card');
console.log('Local vision test passed');
