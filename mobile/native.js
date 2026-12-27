// Android app only: real phone notifications, back button and backup sharing. Takes the place of pwa.js.
{
const {registerPlugin}=capacitorExports,LN=registerPlugin('LocalNotifications'),App=registerPlugin('App'),FS=registerPlugin('Filesystem'),Share=registerPlugin('Share');
let state='prompt',last='',chain=Promise.resolve();const changed=()=>dispatchEvent(new Event('mt-change'));
const quiet=p=>p.catch(()=>{});
window.MT={native:true,queue:[],install:()=>null,notes:()=>state,keep(){},
  async allow(){try{state=(await LN.requestPermissions()).display}catch{state='denied'}last='';changed()},
  // list: [{id,title,body,at,k}] replaces everything scheduled; keep: ids of shown notifications still waiting for an answer
  schedule(list,keep,labels){chain=chain.then(async()=>{
    if(state==='granted'){const j=JSON.stringify([list,labels]);if(j!==last){
      const {notifications:p}=await LN.getPending();if(p.length)await LN.cancel({notifications:p.map(n=>({id:n.id}))});
      await LN.registerActionTypes({types:[{id:'dose',actions:[{id:'take',title:labels.take},{id:'snooze',title:labels.snooze}]}]});
      if(list.length)await LN.schedule({notifications:list.map(n=>({id:n.id,title:n.title,body:n.body,channelId:'doses',actionTypeId:'dose',extra:{k:n.k},schedule:{at:new Date(n.at),allowWhileIdle:true}}))});
      last=j}}
    const {notifications:d}=await LN.getDeliveredNotifications(),old=d.filter(n=>!keep.includes(n.id));if(old.length)await LN.removeDeliveredNotifications({notifications:old});
  }).catch(()=>{last=''});return chain},
  async saveFile(name,text){const {uri}=await FS.writeFile({path:name,data:text,directory:'CACHE',encoding:'utf8'});await Share.share({title:name,files:[uri]})}
};
quiet(LN.createChannel({id:'doses',name:'Medicine reminders',importance:5,visibility:0,vibration:true}));
quiet(LN.checkPermissions().then(r=>{state=r.display;changed()}));
LN.addListener('localNotificationActionPerformed',e=>{const k=e.notification?.extra?.k;if(k){MT.queue.push({a:e.actionId,k});dispatchEvent(new Event('mt-action'))}});
App.addListener('backButton',()=>{if(!MT.onBack?.())App.minimizeApp()});
}
