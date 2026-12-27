// Screenshot pixels stay in the browser and are discarded on close.
(() => {
    const dialog=byId('scanDialog'), group=byId('scanGroup'), file=byId('scanFile');
    const status=byId('scanStatus'), choices=byId('suggestions'), apply=byId('applyScan');
    const start=byId('startScan'), preview=byId('preview');
    let worker, version=0;
    for(const category of categories.slice(1).sort()) group.add(new Option(category,category));
    function reset() {
        version++;
        worker?.terminate();
        choices.replaceChildren();
        apply.disabled=true;
        apply.textContent='Mark selected owned';
        start.disabled=!group.value || !file.files.length;
        status.textContent='';
        preview.hidden=true;
        preview.width=preview.height=1;
    }
    byId('openScan').onclick=()=>{
        group.value=activeCategory==='All'?'':activeCategory;
        reset();
        dialog.showModal();
    };
    byId('closeScan').onclick=()=>dialog.close();
    dialog.onclose=()=>{file.value='';reset()};
    group.onchange=file.onchange=reset;
    const selected=()=>Array.from(choices.querySelectorAll('input:checked'),c=>c.value);
    choices.onchange=()=>{
        const n=selected().length;
        apply.disabled=!n;
        apply.textContent=n?'Mark '+n+' owned':'Mark selected owned';
    };
    apply.onclick=()=>{
        const next=new Set([...collected,...selected()]);
        const previous=collected;
        collected=next;
        try {saveCollected()} catch {
            collected=previous;
            status.textContent='Could not save. Check browser storage and try again.';
            return;
        }
        render();
        dialog.close();
    };
    function show(found, skipped) {
        for(const {id,box} of found) {
            const item=items.find(i=>i.id===id);
            const variants=items.filter(i=>i.image===item.image);
            for(const option of variants) {
                if(collected.has(option.id)) continue;
                const label=document.createElement('label'), check=document.createElement('input');
                check.type='checkbox';
                check.value=option.id;
                const crop=document.createElement('canvas'), img=new Image();
                crop.width=box[2];crop.height=box[3];
                crop.getContext('2d').drawImage(preview,...box,0,0,crop.width,crop.height);
                img.src=option.image; img.alt='Catalog';
                const name=document.createElement('span');
                name.textContent=option.name+' · '+option.baseType+(variants.length>1?' (check variant)':'');
                label.append(check,crop,img,name);
                choices.append(label);
            }
        }
        status.textContent=(choices.children.length ?
            'Check only items you own. Left is your screenshot, right is the catalog. Already owned items are hidden.' :
            'No new matches. Check the category or try a closer crop without tooltips.')+
            (skipped?' '+skipped+' reference image(s) unavailable.':'');
        choices.onchange();
        start.disabled=false;
        status.scrollIntoView({block:'nearest'});
    }
    start.onclick=async()=>{
        reset();
        const job=version;
        start.disabled=true;
        status.textContent='Reading screenshot…';
        try {
            const input=file.files[0];
            if(!input||!input.type.startsWith('image/')||input.type==='image/svg+xml') throw Error();
            const source=await createImageBitmap(input);
            if(job!==version){source.close();return}
            const scale=Math.min(1,1600/Math.max(source.width,source.height));
            preview.width=Math.max(1,Math.round(source.width*scale));
            preview.height=Math.max(1,Math.round(source.height*scale));
            preview.getContext('2d').drawImage(source,0,0,preview.width,preview.height);
            source.close();
            preview.hidden=false;
            status.textContent='Comparing icons locally…';
            const refs=items.filter(i=>i.category.trim()===group.value);
            const unique=refs.filter((i,k)=>refs.findIndex(j=>j.image===i.image)===k);
            const icons=[];
            for(let k=0;k<unique.length;k+=8) {
                if(job!==version) return;
                await Promise.all(unique.slice(k,k+8).map(async i=>{
                    try {
                        if(i.image.endsWith('.svg')) return;
                        const img=new Image();
                        img.src=i.image;
                        await img.decode();
                        icons.push({id:i.id,image:await createImageBitmap(img)});
                    } catch {}
                }));
            }
            const shot=await createImageBitmap(preview);
            if(job!==version) return;
            if(!icons.length) throw Error();
            const task=worker=new Worker('match.js');
            task.onmessage=e=>{task.terminate();if(job===version) show(e.data,unique.length-icons.length)};
            task.onerror=()=>{task.terminate();if(job===version){status.textContent='Scan failed. Try a smaller image in a current browser.';start.disabled=false}};
            task.postMessage({shot,icons},[shot,...icons.map(i=>i.image)]);
        } catch {
            if(job===version){status.textContent='Cannot read the image or load icons. Try a PNG or JPG while online.';start.disabled=false}
        }
    };
})();
