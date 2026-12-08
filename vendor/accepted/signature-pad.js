(() => {
  function bind(preview, { getValue, onChange, clearButton, box }) {
    let revision = 0;
    function refresh() {
      const current = ++revision;
      const value = getValue();
      preview.getContext('2d').clearRect(0,0,preview.width,preview.height);
      preview.dataset.signed = value ? 'true' : '';
      if (!value) return;
      const image = new Image();
      image.onload = () => {
        if (current !== revision) return;
        preview.width=image.naturalWidth;
        preview.height=image.naturalHeight;
        preview.getContext('2d').drawImage(image,0,0);
      };
      image.src=value;
    }
    preview.tabIndex=0;
    preview.setAttribute('role','button');
    preview.setAttribute('aria-label','Open student signature');
    preview.setAttribute('aria-haspopup','dialog');
    preview.style.cursor='pointer';
    preview.style.objectFit='contain';
    const commit=value=>{ onChange(value); box?.classList.remove('missing'); refresh(); };
    preview.onclick=()=>open(getValue(),commit,preview);
    preview.onkeydown=event=>{
      if(event.key==='Enter'||event.key===' ') { event.preventDefault(); preview.click(); }
    };
    if(clearButton) clearButton.onclick=()=>commit(null);
    refresh();
  }

  function open(value,onChange,trigger) {
    if(document.getElementById('largeSignatureDialog')) return;
    const dialog=document.createElement('dialog');
    dialog.id='largeSignatureDialog';
    dialog.className='large-signature-dialog';
    dialog.setAttribute('aria-labelledby','largeSignatureTitle');
    dialog.innerHTML='<h2 id="largeSignatureTitle">Student Signature</h2><div class="large-signature-surface"><canvas aria-label="Student signature area"></canvas></div><footer><button type="button" data-clear>Clear</button><button type="button" data-ok autofocus>OK</button></footer>';
    document.body.append(dialog);
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    const canvas=dialog.querySelector('canvas');
    const ctx=canvas.getContext('2d');
    let ink=value, pointer=null, last=null, revision=0, loading=false;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    function finish() {
      if(pointer===null) return;
      const id=pointer;
      pointer=null;
      if(canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      ink=canvas.toDataURL('image/png');
    }
    function resize() {
      finish();
      const current=++revision;
      const rect=canvas.getBoundingClientRect();
      const dpr=window.devicePixelRatio||1;
      canvas.width=Math.max(1,Math.round(rect.width*dpr));
      canvas.height=Math.max(1,Math.round(rect.height*dpr));
      ctx.lineWidth=3*dpr;
      ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#0876e6';
      loading=Boolean(ink);
      if(!ink) return;
      const image=new Image();
      image.onload=()=>{
        if(current!==revision) return;
        const scale=Math.min(canvas.width/image.width,canvas.height/image.height);
        ctx.drawImage(image,(canvas.width-image.width*scale)/2,(canvas.height-image.height*scale)/2,image.width*scale,image.height*scale);
        loading=false;
      };
      image.onerror=()=>{if(current===revision) loading=false;};
      image.src=ink;
    }
    const point=event=>{
      const rect=canvas.getBoundingClientRect();
      return {x:(event.clientX-rect.left)*canvas.width/rect.width,y:(event.clientY-rect.top)*canvas.height/rect.height};
    };
    canvas.onpointerdown=event=>{
      if(pointer!==null||loading||event.button!==0) return;
      event.preventDefault();pointer=event.pointerId;last=point(event);
      canvas.setPointerCapture(pointer);
      ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(last.x+0.01,last.y+0.01);ctx.stroke();
    };
    canvas.onpointermove=event=>{
      if(event.pointerId!==pointer) return;
      event.preventDefault();const next=point(event);
      ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(next.x,next.y);ctx.stroke();last=next;
    };
    canvas.onpointerup=event=>{if(event.pointerId===pointer) finish();};
    canvas.onpointercancel=event=>{if(event.pointerId===pointer) finish();};
    canvas.onlostpointercapture=finish;
    dialog.querySelector('[data-clear]').onclick=()=>{
      finish();revision++;loading=false;ink=null;ctx.clearRect(0,0,canvas.width,canvas.height);
    };
    dialog.querySelector('[data-ok]').onclick=()=>{finish();onChange(ink);dialog.close();};
    const observer=new ResizeObserver(resize);
    dialog.addEventListener('close',()=>{
      observer.disconnect();revision++;document.body.style.overflow=previousOverflow;
      dialog.remove();trigger.focus({preventScroll:true});
    },{once:true});
    dialog.showModal();resize();observer.observe(canvas);
  }
  window.LargeSignaturePad={bind};
})();
