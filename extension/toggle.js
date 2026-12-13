// Serialize fast clicks, including a click while the service worker starts.
'use strict';
const {name,icons}=chrome.runtime.getManifest();
const greyIcons=Object.fromEntries(Object.entries(icons).map(([size])=>[size,'icons/off'+size+'.png']));
let pending=Promise.resolve();
function syncAction(toggle=false){
  pending=pending.then(async()=>{
    const {enabled}=await chrome.storage.local.get({enabled:true});
    const on=toggle?!enabled:enabled;
    if(toggle)await chrome.storage.local.set({enabled:on});
    await Promise.all([
      chrome.action.setIcon({path:on?icons:greyIcons}),
      chrome.action.setBadgeText({text:''}),
      chrome.action.setTitle({title:name+' — '+chrome.i18n.getMessage(on?'enabledTitle':'disabledTitle')})
    ]);
  }).catch(async error=>{
    console.warn('Smooth Scroll toggle failed',error);
    await chrome.action.setTitle({title:name+' — '+chrome.i18n.getMessage('toggleFailed')}).catch(()=>{});
  });
  return pending;
}
chrome.runtime.onInstalled.addListener(()=>syncAction());
chrome.runtime.onStartup.addListener(()=>syncAction());
chrome.action.onClicked.addListener(()=>syncAction(true));
