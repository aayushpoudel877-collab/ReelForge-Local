import React from 'react';
import {AbsoluteFill,Composition,registerRoot} from 'remotion';

const Card = () => <AbsoluteFill style={{background:'#08172d',color:'white',
  font:'bold 132px Arial',alignItems:'center',justifyContent:'center'}}>
  <div style={{width:110,height:12,background:'#ed902e',marginBottom:36}}/>
  Setup OK
</AbsoluteFill>;

const Root = () => <Composition id="SetupOK" component={Card}
  width={1080} height={1920} fps={30} durationInFrames={90}/>;
registerRoot(Root);
