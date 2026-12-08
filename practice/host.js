import {PracticeRuntime} from './runtime.js?practice=1.0.2';
import {practicePassword} from './settings.js?practice=1.0.2';

const base = new URL('../', import.meta.url);
const contractResponse=await fetch(new URL('build-contract.json',import.meta.url));
if(!contractResponse.ok || !['LOCAL-ONLY-PRACTICE','PUBLIC-PRACTICE'].includes((await contractResponse.json()).mode))throw new Error('PRACTICE_BUILD_REQUIRED: use the adapted local build, not the unbuilt source');
const response = await fetch(new URL('synthetic-config.json', import.meta.url));
if(!response.ok) throw new Error('PRACTICE_CONFIG_UNAVAILABLE');
window.practiceRuntime = new PracticeRuntime(await response.json(), practicePassword);
const frame = document.querySelector('iframe');
const login = () => { frame.src = new URL("vendor/accepted/index.html?practice=1.0.2", base); };
const dialog = document.querySelector('dialog');
document.querySelector('#practiceTools').addEventListener('click',()=>dialog.showModal());
document.querySelector('#cancelReset').addEventListener('click',()=>dialog.close());
document.querySelector('#confirmReset').addEventListener('click',()=>{
  window.practiceRuntime.reset(); dialog.close(); login();
});
login();
