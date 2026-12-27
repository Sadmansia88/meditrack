// Install, offline and phone notifications. Only for a self-hosted copy; does nothing inside a Claude artifact.
{
const on=!window.claude&&window.isSecureContext&&'serviceWorker'in navigator;
const alone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let ask=null;const changed=()=>dispatchEvent(new Event('mt-change'));
window.MT={
  install:()=>!on||alone()?null:ask?'button':ios?'ios':'menu',
  async doInstall(){if(!ask)return;const a=ask;ask=null;a.prompt();await a.userChoice.catch(()=>{});changed()},
  notes:()=>!on||!('Notification'in window)?null:Notification.permission,
  async allow(){try{await Notification.requestPermission()}catch{}changed()},
  async notify(title,body,tag){if(MT.notes()!=='granted')return;try{(await navigator.serviceWorker.ready).showNotification(title,{body,tag,renotify:true,requireInteraction:true,icon:'icons/icon-192.png',vibrate:[200,100,200]})}catch{}},
  keep(){if(on)navigator.storage?.persist?.().catch(()=>{})}
};
if(on){
  const head=(t,a)=>document.head.append(Object.assign(document.createElement(t),a));
  head('link',{rel:'manifest',href:'manifest.webmanifest'});head('link',{rel:'apple-touch-icon',href:'icons/apple-touch-icon.png'});
  head('meta',{name:'theme-color',content:'#087F8C'});head('meta',{name:'apple-mobile-web-app-title',content:'MediTrack'});
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;changed()});addEventListener('appinstalled',()=>{ask=null;changed()});
  addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
}
