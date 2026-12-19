/* Original screen-print illustrations. Everything is drawn locally, at export resolution. */
(() => {
  'use strict';
  const {t, zh, button, icon, element, modal} = window.PolarisUI;
  const T = window.PolarisTime;
  const title = t('邮戳工坊', 'Postmark studio');
  const series = [t('雪峰初照','First light'),t('星海环行','Orbital flight'),t('极夜灯塔','Polar beacon')];
  const paper = '#f8eed5', ink = '#152327', red = '#c8321c';
  const tau = 2 * Math.PI;

  function paint(ctx, number, city, date, message) {
    const rect = (color,x,y,w,h) => {ctx.fillStyle = color; ctx.fillRect(x,y,w,h);};
    const draw = (color, path, width) => {
      if (width) {ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(path);}
      else {ctx.fillStyle = color; ctx.fill(path);}
    };
    const shape = (color, path, width) => draw(color, new Path2D(path), width);
    const circle = (color,x,y,r,width) => {
      const p = new Path2D();
      p.arc(x,y,r,0,tau);
      draw(color,p,width);
    };
    function star(x,y,r,color = paper) {
      ctx.save(); ctx.translate(x,y); ctx.scale(r/20,r/20);
      shape(color,'M0-22 4-4 20 0 4 4 0 22-4 4-20 0-4-4Z');
      ctx.restore();
    }
    function type(text,x,y,size,color = ink,limit = 432,align = 'left',font = '"Microsoft YaHei",system-ui,sans-serif') {
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.font = 'bold ' + size + 'px ' + font;
      ctx.fillText(text,x,y,limit);
    }
    function hatch(path, color, step) {
      ctx.save();
      ctx.clip(new Path2D(path));
      for (let x = -750; x < 1100; x += step) shape(color, 'M' + x + ' 685l570-670', 2);
      ctx.restore();
    }
    ctx.clearRect(0,0,1560,720);
    rect(paper,0,0,1560,720);
    ctx.save();
    ctx.beginPath();ctx.rect(38,38,1000,644);ctx.clip();
    const sky = [paper,'#13252e','#173d49'][number];
    rect(sky,38,38,1000,644);
    if (number) {
      for (let i = 1; i < 240; i++) circle('#fff5db', (i*227)%1039,(i*i*13)%683, .6 + (i%4)*.42);
      for (const [x,y,r] of [[144,263,10],[300,123,19],[907,175,11],[807,96,6],[870,380,13],[445,330,8]]) star(x,y,r);
    }

    if (number === 0) {
      // Red sun, alpine ridges, observatory and long cast shadows.
      for (let i = 0; i < 110; i++) {
        const a = i * tau/110;
        shape('#d6b183', 'M650 300l' + 900*Math.cos(a) + ' ' + 900*Math.sin(a), 1.25);
      }
      circle('#d7562d',650,300,242,2);
      circle('#de4222',650,300,221);
      for (let y = 0; y < 26; y++) {
        const half = Math.sqrt(221*221 - (y*8)**2);
        rect(paper,650 - half,300 + y*8,half*2,1+y/5);
      }
      shape('#bf4024','M0 520 145 336 211 371 354 232 575 441 703 334 809 395 962 238 1055 345V720H0Z');
      const ridge = 'M0 550 126 390 211 437 302 385 347 399 564 176 676 330 700 318 789 402 932 302 1056 426V730H0Z';
      shape('#34484b',ridge);
      hatch(ridge,'#698181',7);
      shape(paper,'M211 437 302 385 347 399 564 176 485 329 449 315 409 387 368 368 345 418 307 410 251 454Z M564 176 676 330 702 319 790 402 663 364 631 311 625 352 581 280Z M781 418 932 302 879 392 859 377Z');
      shape(ink,'M566 177 582 301 638 436 513 370 451 429 498 350 484 328Z M30 479 417 527 657 391 723 419 878 376 1044 428 1048 704H18Z');
      shape('#d95028','M0 694 196 565 361 590 739 410 644 524 753 496 1050 375V704Z');
      hatch('M60 695 739 410 507 616 1050 386V705Z',paper,8);
      shape(ink,'M0 512 180 467 315 467 401 555 663 626 1046 470V700H0Z');
      circle(ink,231,416,83);
      shape(ink,'M133 412h195v69H133Z M225 355l88-70 22 30-81 87Z');
      rect(paper,143,414,176,5);
      for(let i=0;i<6;i++) rect(paper,161+i*26,432,9,14);
      shape(paper,'M165 405Q173 348 222 341Q188 362 185 405Z');
      shape(ink,'M116 485V315M102 476H359',5);
      shape(red,'M116 317l84 15-84 16Z');
      star(846,135,38,ink);
    } else if (number === 1) {
      // A polar orbit above a striped planet and a two-wing satellite.
      circle('#f6ab68',850,772,488,3);
      circle('#dc492c',850,772,467);
      for (let i=0;i<50;i++) {
        const p = new Path2D();
        p.arc(850,772,455-i*9,Math.PI,2*Math.PI);
        draw('#8d2720',p,1+i*.12);
      }
      ctx.save();
      ctx.translate(535,355);ctx.rotate(-.38);
      for (const k of [0,1,2]) {
        const p = new Path2D();
        p.ellipse(0,0,530+k*20,145+k*36,0,0,tau);
        draw(k === 0 ? paper : '#a2b0a5',p,k === 0 ? 4 : 1.4);
      }
      circle(paper,0,-145,9); circle(paper,508,41,13);
      ctx.translate(-40,-86);
      for (const dir of [-1,1]) {
        ctx.save();ctx.scale(dir,1);
        rect(paper,30,-6,225,12);
        rect(paper,84,-52,162,104);
        for (let x=0;x<5;x++) for(let y=0;y<3;y++) rect('#2f6470',89+x*31,-47+y*33,28,29);
        ctx.restore();
      }
      rect(ink,-49,-46,98,158);rect(paper,-44,-41,88,147);
      rect('#bdb398',0,-41,44,147);rect(red,-44,18,88,27);
      shape(paper,'M-87-73Q0 35 87-73Z M-3-70H3V-124H-3Z');
      circle('#ef562c',0,-123,9);
      ctx.restore();
      star(740,180,43);
    } else {
      // Aurora, a beam of light and reflections in the ice.
      for (let i=0;i<104;i++) {
        const y = 164 + Math.round(80*Math.sin(i*.055));
        shape('rgba(106,220,195,.52)','M'+(i*11)+' '+y+'l145-280',4);
      }
      circle(paper,765,230,93);
      shape('#f6d186','M318 273 1040 109V318Z');
      shape('#244d55','M0 443 142 325 239 411 398 355 479 406 656 292 731 334 858 267 1038 384V522H0Z');
      shape(paper,'M480 406 656 292 731 334 858 267 928 318 858 292 845 309 821 305 730 352 663 314 620 352 603 348Z');
      rect('#407777',0,458,1050,238);
      for (let i = 0; i < 100; i++) {
        rect(i%3 ? '#a2c6b7' : ink,(i*167)%1043,460+(i*43)%222,52+i%110,2);
        rect('#f1d596',655+(i*43)%197,463+(i*37)%218,20+i%38,2);
      }
      shape(ink,'M0 432 148 386 192 441 384 435 644 554 422 540 586 588 0 645Z');
      shape(paper,'M228 451 269 291H331L367 451Z');
      shape(red,'M262 324H338L351 378H248Z');
      shape('#17212b59','M269 291H300V451H228Z');
      shape(ink,'M248 282H354V298H248Z M249 246 300 207 350 246Z M297 221V172H303V221Z');
      rect(red,266,248,68,34);
      rect(paper,281,248,46,34);
      rect(ink,292,406,22,45);
      star(318,264,45); star(300,170,12,'#ef4529');
      shape(ink,'M0 676 194 609 346 676 724 654 1045 544V688H0Z');
    }
    // Fine ink flecks, edition, cancellation and perforations.
    for (let i = 1; i < 6400; i++) {
      rect(i%2 ? '#00000024' : '#ffffff42', i*571%1049, i*i*7%691,1+(i%3),1);
    }
    type('PV  /  0'+(number+1),76,110,34,number ? paper : ink,202,'left','Consolas,monospace');
    type('POLARIS    •    CORRESPONDENCE',78,643,19,paper);
    ctx.restore();
    shape(ink,'M38 38H1522V682H38Z',3);
    shape(ink,'M1038 38V682',2);
    for (let i=0;i<3;i++) shape(red,'M'+(1109+i*28)+' 80h20l-14 34h-20Z');
    type('POLARIS–VI',1214,114,43,ink,248);
    type(zh ? city.zh : city.en,1090,214,66,ink,370);
    const coordinate = (value, positive, negative) => Math.abs(value).toFixed(2) + '°' + (value<0 ? negative : positive);
    type(coordinate(city.lat,'N','S') + '   ' + coordinate(city.lon,'E','W'),1094,262,26,ink,363,'left','Consolas,monospace');
    shape(ink,'M1093 293H1465M1093 536H1465',2);
    type('0'+(number+1)+' / 03',1207,369,26,red);
    type(series[number],1205,433,43,ink,260);
    type(['ALPINE DAWN','POLAR ORBIT','BEACON'][number],1207,479,23,ink);
    type(message,1091,613,40,ink,373);
    for (let y=374;y<480;y+=23) shape(number===1 ? paper : red,'M705 '+y+'q50-37 99 0t99 0t99 0',4);
    ctx.save();ctx.translate(1032,417);ctx.rotate(-.21);
    circle(paper,0,0,127);circle(red,0,0,120,7);circle(red,0,0,108,2);
    shape(red,'M-107-28H107M-107 28H107',4);
    star(-65,-56,10,red);star(65,-56,10,red);
    type(city.id,0,-43,40,red,92,'center');
    type(date.replaceAll('-','.'),0,11,30,red,196,'center','Consolas,monospace');
    type('POLARIS',0,72,30,red,139,'center');
    ctx.restore();
    ctx.save();ctx.globalCompositeOperation = 'destination-out';
    for(let x=15; x<1560; x+=30) {circle(ink,x,0,8); circle(ink,x,720,8);}
    for(let y=15; y<720; y+=30) {circle(ink,0,y,8); circle(ink,1560,y,8);}
    ctx.restore();
  }

  function studio(addFile) {
    const sheet = element('section', 'pv-instrument pv-post-panel',
      '<div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; POST</div><h2>' + title + '</h2>');
    const stage = element('div', 'pv-print'), canvas = document.createElement('canvas');
    canvas.width = 1560;
    canvas.height = 720;
    canvas.setAttribute('role','img');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    stage.append(canvas);
    const styles = element('div', 'pv-editions'), fields = element('div', 'pv-post-fields');
    const label = (caption, control) => {
      const wrap = element('label','');
      wrap.append(caption,control);
      fields.append(wrap);
    };
    let number = 0, chosen = false;
    const city = element('select','pv-post-city');
    for (const place of T.cities) {
      try { T.local(0,place); } catch (_) { continue; }
      city.add(new Option((zh ? place.zh : place.en) + ' · ' + place.id, place.id));
    }
    if (!city.length) return;
    const home = window.PolarisUI.preference('cities')?.[0];
    city.value = Array.from(city.options).some(opt => opt.value === home) ? home : 'SHA';
    if (!city.value) city.selectedIndex = 0;
    const date = element('input','pv-post-date'), message = element('input','pv-post-message');
    date.type = 'date'; date.min = '1900-01-01'; date.max = '2099-12-31'; date.required = true;
    message.maxLength = 16;
    message.autocomplete = 'off';
    message.value = t('见字如晤','Yours sincerely');
    label(t('城市','City'),city);
    label(t('纪念日期','Date'),date);
    label(t('题字 · 最多 16 字','Inscription · 16 max'),message);
    const actions = element('div', 'pv-instrument-actions');
    const status = element('div', 'pv-post-status');
    status.setAttribute('role','status');
    const save = button('pv-save-post', icon('down') + t('下载 PNG','Save PNG'), () => output(false));
    const add = button('pv-main pv-add-post', icon('clip') + t('添加到附件','Attach to draft'), () => output(true));
    actions.append(save);
    if (addFile && window.File) actions.append(add);
    const hint = element('div','pv-post-hint',t('仅在本机绘制，添加后可在草稿中移除。','Drawn locally. Attachments can be removed from the draft.'));
    series.forEach((name,i) => styles.append(button('pv-edition', name, () => { number = i; update(); })));
    sheet.append(stage, styles, fields, hint, status, actions);
    const dialog = modal('pv-post-dialog',title,sheet);
    if (!dialog) return;
    function today() {
      if (!chosen) date.value = T.local(Date.now(),T.places.get(city.value)).date;
      update();
    }
    function update() {
      Array.from(styles.children).forEach((b,i) => b.setAttribute('aria-pressed',String(number === i)));
      save.disabled = add.disabled = !date.validity.valid;
      status.textContent = save.disabled ? t('请选择 1900 至 2099 年的有效日期。','Choose a valid date from 1900 to 2099.') : '';
      const place = T.places.get(city.value);
      canvas.setAttribute('aria-label',[series[number],city.selectedOptions[0].text,date.value,message.value].join(' · '));
      paint(ctx,number,place,save.disabled ? '----/--/--' : date.value,message.value.trim());
    }
    city.onchange = today;
    date.oninput = () => { chosen = true; update(); };
    message.oninput = update;
    today();
    function output(upload) {
      if (save.disabled || !date.validity.valid) return;
      const name = 'Polaris-VI-' + city.value + '-' + date.value + '-0' + (number+1) + '.png';
      save.disabled = add.disabled = styles.inert = fields.inert = true;
      const fail = () => {
        status.textContent = t('未能完成，请检查编辑器或附件限制。','Unable to complete. Check the editor and attachment limits.');
      };
      canvas.toBlob(blob => {
        if (!dialog.open) return;
        save.disabled = add.disabled = styles.inert = fields.inert = false;
        if (!blob) return fail();
        if (upload) {
          if (addFile(new File([blob],name,{type:'image/png'}))) dialog.close();
          else fail();
        } else {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = name;
          document.body.append(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(link.href),30000);
        }
      },'image/png');
    }
  }
  function attach(tools, addFile) {
    if (!window.HTMLDialogElement || !window.Path2D || !T || !HTMLCanvasElement.prototype.toBlob) return;
    const trigger = button('pv-postmark',icon('stamp') + t('邮戳','Postmark'), () => studio(addFile));
    trigger.title = title;
    trigger.setAttribute('aria-label',title);
    trigger.setAttribute('aria-haspopup','dialog');
    tools.querySelector('.pv-check').before(trigger);
  }
  window.PolarisPostmark = {attach};
})();
