// SillyTavern 1.19 awaits the activation hook before loading Amily2.
const root = new URL('../ST-Amily2-Chat-Optimisation/core/',import.meta.url);
const large = 'Number.MAX_SAFE_INTEGER';
function change(source, needle, replacement, count=1) {
    if (source.split(needle).length !== count+1) throw Error('Amily2 版本不匹配: '+needle);
    return source.replaceAll(needle, replacement);
}
export function patch(file, source) {
    switch(file) {
    case 'historiography/editor-protection.js':
        source = change(source,'export function initializeHistoriographyEditorProtection(',
            'export function initializeHistoriographyEditorProtection(){return ()=>{}} function unusedProtection(');
        break;
    case 'historiographer.js':
        for (const entry of ['executeRefinement(worldbook,loreKey,options={})','executeActiveLedgerRefinement()', 'maybeNotifyRefinementThreshold()', 'executeSegmentedRefinement(worldbook,manifestKey,options={})']) {
            const start = 'async function '+entry+'{';
            source = change(source,start,start+'return false;');
        }
        source = change(source,'function getHistoriographyResidentMaxTokens(){','function getHistoriographyResidentMaxTokens(){return '+large+';');
        for(const arg of ['limits','refinementLimits']) source=change(source,'maxTailTokens:'+arg+'.inputMaxTokens','maxTailTokens:'+large);
        break;
    case 'historiography-ledger.js':
        source=change(source,'budget=clampInteger(maxTokens,48e3,4e3,128e3)','budget=Infinity');
        break;
    case 'historiography/segmented-ledger.js':
        source=change(source,'export function normalizeHistoriographyResidentMaxTokens(','export function normalizeHistoriographyResidentMaxTokens(){return Infinity} function oldLimit(');
        break;
    case 'historiography/segmented-runtime.js':
        source=change(source,'(maxTailTokens,0xa)||0xbb80','(maxTailTokens,0xa)||0xbb80,Infinity',2);
        source=change(source,'(maxResidentTokens,0xa)||0x11940','(maxResidentTokens,0xa)||0x11940,Infinity',3);
        break;
    default: throw Error(file);
    }
    // Blob modules need absolute URLs for all original imports.
    return source.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"\n]+|\/scripts\/[^'"\n]+|\/script\.js)\2/g,
        (_,prefix,q,path)=>prefix+q+new URL(path,new URL(file,root)).href+q);
}
export async function activate(){
    const files=['historiographer.js','historiography-ledger.js','historiography/editor-protection.js','historiography/segmented-ledger.js','historiography/segmented-runtime.js'];
    try {
        const signal=AbortSignal.timeout(4000);
        const modules=await Promise.all(files.map(async file=>{
            const url=new URL(file,root).href;
            const response=await fetch(url,{cache:'no-store',signal});
            if(!response.ok) throw Error(file+' '+response.status);
            return [url,patch(file,await response.text())];
        }));
        signal.throwIfAborted();
        const imports=Object.fromEntries(modules.map(([url,text])=>[url,URL.createObjectURL(new Blob([text],{type:'text/javascript'}))]));
        const map=document.createElement('script');
        map.type='importmap';
        map.textContent=JSON.stringify({imports});
        document.head.append(map);
        if(modules.some(([url])=>import.meta.resolve(url)!==imports[url])) throw Error('浏览器未接受模块映射');
        const style=document.createElement('style');
        style.textContent=`#amily2_mhb_large_refine_active,#amily2_mhb_large_refine_execute,.amily2-refinement-limit-row:has([id^="historiography_"]),[data-amily-i18n="summary.budgetHelp"]{display:none!important}`;
        document.head.append(style);
        console.info('[Amily2] 仅小总结补丁映射成功');
    }catch(e){ console.warn('[Amily2] 仅小总结补丁未完整加载',e); }
}
