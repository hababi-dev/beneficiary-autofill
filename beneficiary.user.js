// ==UserScript==
// @name         Auto Fill Bank Beneficiary (Custom Daily Schedule & Always USD)
// @namespace    http://tampermonkey.net/
// @version      3.3.2
// @updateURL    https://raw.githubusercontent.com/hababi-dev/beneficiary-autofill/release/beneficiary.meta.js
// @downloadURL  https://raw.githubusercontent.com/hababi-dev/beneficiary-autofill/release/beneficiary.user.js
// @description  أيقونة دائمة وتعبئة متدرجة تبدأ بالدولة ثم الدولار الأمريكي ثم السويفت ثم بيانات المستفيد
// @match        https://*.alahliecorp.com/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
    'use strict';
    const fail = message => { throw new Error(message); };
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const clean = value => String(value ?? '').normalize('NFKC')
        .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
    const norm = value => clean(value).toLowerCase().replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي').replace(/[\u0640\u064b-\u065f\u0670]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const digits = value => value.replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15));
    const compact = value => digits(clean(value)).replace(/\s/g, '').toUpperCase();
    const labels = {
        swift: 'السويفت', account: 'رقم الحساب أو الآيبان', name: 'اسم المستفيد',
        short: 'الاسم المختصر', city: 'مدينة المستفيد', address: 'عنوان المستفيد',
        country: 'بلد المستفيد', currency: 'العملة'
    };
    const keys = new Map();
    function aliases(key, names) {
        for (const name of names.split('|')) keys.set(norm(name), key);
    }
    const swiftLabels = 'السويفت|سويفت|السويفت كود|سويفت كود|كود السويفت|رمز السويفت|رمز السويفت كود|swift|swift code|swift bic|bic|swiftbic';
    aliases('swift',swiftLabels);
    // نقبل عناوين بنك المستفيد الكاملة دون الخلط بينها وبين سويفت البنك الوسيط.
    for (const label of swiftLabels.split('|')) {
        for (const suffix of ['للبنك المستفيد','لبنك المستفيد','البنك المستفيد','بنك المستفيد','للبنك']) {
            keys.set(norm(label + ' ' + suffix), 'swift');
        }
    }
    aliases('swift','beneficiary bank swift code|beneficiary bank swift|beneficiary bank bic|beneficiary bank swift bic');
    aliases('account', 'رقم الحساب|رقم حساب المستفيد|رقم الحساب البنكي|رقم الحساب أو الآيبان|رقم الحساب الآيبان|الآيبان|آيبان|رقم الآيبان|iban|account number|account');
    aliases('name', 'اسم المستفيد|اسم المستفيد الكامل|اسم المستفيد كاملا|beneficiary name|full name|name');
    aliases('short', 'الاسم المختصر|اسم المستفيد المختصر|short name');
    aliases('city', 'مدينة المستفيد|المدينة|مدينة|city|beneficiary city');
    aliases('address', 'عنوان المستفيد|العنوان|عنوان|address|beneficiary address');
    aliases('country', 'بلد المستفيد|دولة المستفيد|الدولة|البلد|دولة|بلد|beneficiary country|country');
    aliases('currency', 'عملة التحويل|العملة|عملة|currency');

    function parse(text) {
        const data = {};
        for (const line of text.split(/\r?\n/)) {
            const match = clean(line).match(/^([^:：]+)[:：](.*)$/u);
            if (!match) continue;
            const key = keys.get(norm(match[1]));
            if (!key) continue;
            let value = clean(match[2]);
            if (!value) continue;
            if (key === 'swift' || key === 'account') value = compact(value);
            if (data[key] && data[key] !== value) fail('توجد قيم مختلفة لحقل ' + labels[key] + '. راجع النص.');
            data[key] = value;
        }
        const missing = ['swift','account','name'].filter(k => !data[k]);
        if (missing.length) fail('بيانات ناقصة — ' + missing.map(k => labels[k]).join('، '));
        if (!/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(data.swift))
            fail('راجع صيغة السويفت. يجب أن يتكون من 8 أو 11 خانة.');
        if (!/^[A-Z0-9-]+$/.test(data.account) || !/[A-Z0-9]/.test(data.account))
            fail('راجع حروف وأرقام الحساب أو الآيبان.');
        if (data.address) data.address = data.address.slice(0, 35).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
        if (data.currency && !isUSD(data.currency, data.currency)) fail('العملة المكتوبة غير مؤكدة كدولار أمريكي. راجع النص.');
        return data;
    }

    // أسماء محلية من المتصفح، دون إرسال بيانات المستفيد إلى خدمة ترجمة.
    const regions = new Map(), namesAr = new Map();
    const codes = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
        'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
        'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
        'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' +
        'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ ' +
        'TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');
    const ar = new Intl.DisplayNames(['ar'], {type:'region'});
    const en = new Intl.DisplayNames(['en'], {type:'region'});
    for (const code of codes) {
        namesAr.set(code, ar.of(code));
        for (const name of [code, ar.of(code), en.of(code)]) regions.set(norm(name), code);
    }
    const extra = {
        CN:'الصين|جمهورية الصين الشعبية|الصين الشعبية|China Mainland|Mainland China|People’s Republic of China|China People’s Republic of|CHN|PRC',
        HK:'هونغ كونغ|هونج كونج|هونغ كونج|Hong Kong|Hong Kong SAR China|HKG',
        MO:'ماكاو|مكاو|Macau|Macao', TW:'تايوان|Taiwan', IN:'الهند|IND',
        US:'الولايات المتحدة الأمريكية|أمريكا|الولايات المتحدة|USA|U.S.A.|United States of America',
        GB:'المملكة المتحدة|بريطانيا|بريطانيا العظمى|UK|Great Britain|GBR',
        AE:'الامارات|الامارات العربية المتحدة|UAE|ARE', SA:'السعودية|المملكة العربية السعودية|KSA|SAU',
        TR:'Turkey|تركيا|Türkiye|TUR', KR:'كوريا الجنوبية|جمهورية كوريا|South Korea|Korea Republic of',
        EG:'جمهورية مصر العربية|مصر|EGY', JO:'المملكة الأردنية الهاشمية', RU:'روسيا|Russian Federation',
        VN:'فيتنام|Viet Nam', DE:'المانيا|DEU', NL:'هولندا', PK:'باكستان|PAK', BD:'بنغلادش|بنجلاديش|بنغلاديش',
        PH:'الفلبين|فلبين', ID:'اندونيسيا|إندونيسيا', TH:'تايلند|تايلاند', CZ:'التشيك|Czech Republic'
    };
    for (const [code, names] of Object.entries(extra))
        for (const name of names.split('|')) regions.set(norm(name), code);

    function region(name) {
        const plain = norm(name);
        if (regions.has(plain)) return regions.get(plain);
        const parts = plain.split(' ');
        // قوائم مثل «CN - الصين» أو «الصين (CHINA)». لا تستخدم مطابقة جزئية.
        for (let i = 1; i < parts.length; i++) {
            const left = regions.get(parts.slice(0,i).join(' '));
            const right = regions.get(parts.slice(i).join(' '));
            if (left && left === right) return left;
        }
        return null;
    }
    const available = o => o && !o.disabled && !o.closest('optgroup[disabled]') && !!o.value.trim();
    // قيمة الخيار قد تكون معرّفًا داخليًا للبنك. نعتمد على اسم الدولة المعروض.
    const countryLabel = o => clean(o?.label) || clean(o?.text);
    const countryCode = o => region(countryLabel(o));
    function findCountry(select, name) {
        const code = region(name);
        if (!norm(name)) return null;
        const matches = [...select.options].filter(o => available(o) &&
            (code ? countryCode(o) === code : norm(countryLabel(o)) === norm(name)));
        if (matches.length > 1) fail('يوجد أكثر من خيار للدولة نفسها. اخترها يدويًا.');
        return matches[0] || null;
    }
    function isUSD(value, text) {
        const v = clean(value).toUpperCase();
        const t = norm(text);
        if (/(^| )(cad|aud|nzd|hkd|sgd|twd|sar|eur|gbp|cny|canadian|australian|كندي|استرالي|سنغافوري|نيوزيلندي)( |$)/.test(t))
            return false;
        const usdText = /(^| )usd( |$)/.test(t) ||
            ['دولار امريكي','الدولار الامريكي','دولار الولايات المتحدة','us dollar','us dollars','united states dollar','american dollar'].includes(t);
        if (/^[A-Z]{3}$/.test(v) && v !== 'USD') return false;
        return v === 'USD' || v === '840' || usdText;
    }
    const usdOption = o => available(o) && isUSD(o.value, o.text);
    const selected = select => select?.selectedOptions[0];
    const selectors = {
        swift:['#swiftBic','input[name="beneficiary.swiftbic" i]','input[name="swiftBic" i]'],
        account:['#accountNumber','input[name="beneficiary.accountNumber" i]','input[name="accountNumber" i]'],
        name:['#beneficiaryName','input[name*="beneficiaryName" i]', 'input[placeholder*="الإسم كاملا"],input[placeholder*="الاسم كاملا"]'],
        short:['#shortName','input[name*="shortName" i]', 'input[placeholder*="الاسم المختصر"],input[placeholder*="الإسم المختصر"]'],
        address:['#beneficiaryAddress,#address','input[name="beneficiary.address" i]', 'input[name*="address" i],input[id*="address" i]'],
        city:['#beneficiaryCity,#city','input[name="beneficiary.city" i]', 'input[id*="city" i]:not([id*="bank" i]),input[name*="city" i]:not([name*="bank" i]):not(#bankCity)'],
        country:['select#beneficiaryCountry,select[name="beneficiary.country" i]','select#country','select[name*="country" i],select[id*="country" i]'],
        currency:['select#beneficiaryCurrency,select[name="beneficiary.currency" i]','select#currency','select[name*="currency" i],select[id*="currency" i]']
    };
    function field(key, scope = document) {
        for (const selector of selectors[key]) {
            const found = [...scope.querySelectorAll(selector)].filter(el =>
                el.matches('select,input:not([type="hidden"])') && !el.closest('template,[hidden]'));
            if (found.length > 1) fail('تعذّر تحديد حقل واحد لـ' + labels[key] + '.');
            if (found.length) return found[0];
        }
        // عند غياب أسماء القوائم لا تعتمد على ترتيبها في الصفحة.
        if (key === 'country' || key === 'currency') {
            const candidates = [...scope.querySelectorAll('select')].filter(select => {
                if (select.closest('template,[hidden]')) return false;
                const options = [...select.options].filter(available);
                if (key === 'currency') return options.some(o => usdOption(o) &&
                    (clean(o.value).toUpperCase() === 'USD' || isUSD('',o.text)));
                const countries = new Set(options.map(countryCode).filter(Boolean));
                return countries.has('CN') && countries.size >= 2;
            });
            if (candidates.length > 1) fail('تعذّر تمييز قائمة ' + labels[key] + ' بشكل مؤكد.');
            return candidates[0] || null;
        }
        return null;
    }
    function setOption(select, option, notifyAgain = false) {
        if (!select || select.disabled || !available(option)) fail('الخيار المطلوب غير متاح.');
        if (selected(select) === option && !notifyAgain) return;
        select.selectedIndex = option.index;
        select.dispatchEvent(new Event('input',{bubbles:true}));
        select.dispatchEvent(new Event('change',{bubbles:true}));
        const jq = window.jQuery || window.$;
        if (typeof jq === 'function' && jq.fn?.selectpicker && jq(select).data('selectpicker'))
            jq(select).selectpicker('refresh');
    }
    function setInput(el, value, lookup = false) {
        if (!el || el.disabled || el.readOnly || !el.isConnected) fail('أحد حقول الإدخال غير متاح.');
        el.focus({preventScroll:true});
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
        el.dispatchEvent(new Event('input',{bubbles:true}));
        el.dispatchEvent(new Event('change',{bubbles:true}));
        if (lookup && el.isConnected && compact(el.value) === value) {
            for (const type of ['keydown','keyup']) {
                el.dispatchEvent(new KeyboardEvent(type,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true,cancelable:true}));
            }
        }
        el.blur();
    }

    const editable = el => el?.isConnected && !el.matches(':disabled') && !el.readOnly &&
        el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
    const details = ['account','name','short','address','city'];
    const same = (key,a,b) => key === 'account' ? compact(a) === compact(b) : clean(a) === clean(b);
    // بعض النماذج تعرض السويفت بعد البحث في حقلين، ولا نكتب في حقل الفرع.
    function branchCode(form) {
        const candidates = new Set();
        const add = el => {
            if (!el || !form.contains(el) || el.closest('template,[hidden]') ||
                el.matches('input[type="hidden"]')) return;
            const code = compact(el.value ?? el.textContent);
            if (/^[A-Z0-9]{3}$/.test(code)) candidates.add(code);
        };
        const branchId = /^(?:beneficiary)?(?:bank|swiftbic|swift|bic)?branch(?:code|id|name|number|no)?$/i;
        for (const el of form.querySelectorAll('input,select,output,span[id],div[id]')) {
            if ([el.id, el.getAttribute('name')].some(id => id && branchId.test(id.replace(/[._:\-]/g,'')))) add(el);
        }
        const titles = ['الفرع','رمز الفرع','فرع البنك','branch','branch code','bank branch'];
        for (const label of form.querySelectorAll('label,span,div,th,dt,strong')) {
            if (label.children.length > 2 || !titles.includes(norm(label.textContent))) continue;
            if (label.control && form.contains(label.control)) {
                add(label.control);
                continue;
            }
            const sibling = label.nextElementSibling;
            if (sibling && !sibling.children.length) add(sibling);
            for (let group = label.parentElement, i = 0; group && group !== form && i < 3; i++, group = group.parentElement) {
                const fields = group.querySelectorAll('input:not([type="hidden"]),select,output');
                if (fields.length) {
                    if (fields.length === 1) add(fields[0]);
                    break;
                }
            }
        }
        if (candidates.size > 1) fail('ظهرت رموز فرع مختلفة. راجع فرع البنك.');
        return [...candidates][0] || '';
    }
    function swiftMatches(form, expected) {
        const el = field('swift',form);
        const value = compact(el?.value);
        if (!value) return false;
        const base = expected.slice(0,8);
        const suffix = expected.slice(8) || 'XXX';
        if (value !== base && value !== base + suffix)
            fail('رمز السويفت الظاهر لا يطابق الرمز الملصق.');
        const branch = branchCode(form);
        if (branch && branch !== suffix) fail('رمز الفرع الظاهر لا يطابق فرع السويفت. راجع الفرع قبل المتابعة.');
        if (value.length === 8 && expected.length === 11 && !branch) return false;
        return el.validity.valid && el.getAttribute('aria-invalid') !== 'true';
    }
    function inspect(get, data, phase = 'ready') {
        const plan = [], skipped = [];
        for (const key of details) {
            const el = get(key);
            // في بداية النموذج تكون معظم الحقول غير موجودة.
            if (!el && phase === 'initial') continue;
            const value = key === 'short' ? data.short || data.name : data[key];
            if (el && clean(el.value) && (!value || !same(key,el.value,value)))
                fail('توجد قيمة مختلفة في حقل ' + labels[key] + '. افتح نموذجًا فارغًا أو راجع الحقل قبل المتابعة.');
            if (!value) {
                if (el?.required) fail('حقل مطلوب — ' + labels[key]);
                if (el) skipped.push(labels[key]);
                continue;
            }
            if (!el) fail('لم أجد حقل ' + labels[key] + '.');
            if (plan.some(item => item.el === el)) fail('تعذّر تمييز حقول المستفيد.');
            if (el.maxLength >= 0 && value.length > el.maxLength)
                fail(labels[key] + ' يتجاوز الحد المسموح (' + el.maxLength + ').');
            if (phase === 'verify' && (!same(key,el.value,value) || !el.validity.valid || el.getAttribute('aria-invalid') === 'true'))
                fail('راجع حقل ' + labels[key] + '، لم يُقبل كما هو.');
            plan.push({key,el,value});
        }
        return {plan,skipped};
    }
    // تغيّر معاملات الرابط أو موضع التمرير لا يعني مغادرة النموذج.
    function routeKey() {
        const hash = location.hash.slice(1).replace(/^!/, '').split('?')[0];
        const route = hash.includes('/') || /^(accounts|beneficiaries|login|logout)$/i.test(hash) ? hash : '';
        return location.origin + location.pathname + '#' + route;
    }
    let busy = false, generation = 0, stopReason = '';
    async function fill(text, token) {
        const data = parse(text);
        let route = routeKey();
        let country = field('country');
        if (!country) fail('افتح نموذج إضافة المستفيد وانتظر ظهور قائمة الدولة ثم اضغط على التعبئة.');
        let scope = country.form || document;
        const get = key => field(key,scope);
        const identity = el => el === document ? 'document' :
            JSON.stringify([el.tagName,el.id,el.getAttribute('name')]);
        const formId = identity(scope), countryId = identity(country);
        let initialLabel = '', swiftEntered = false;
        const completed = new Map();
        if (!/accounts|beneficiar/i.test(location.pathname + location.hash) &&
            !/beneficiar/i.test([country.id,country.name,scope.id,scope.name].join(' ')) &&
            !get('swift') && !/إضافة مستفيد|اضافة مستفيد|مستفيد دولي|add beneficiary/i.test(
                [...scope.querySelectorAll('h1,h2,h3,legend,label')].map(el=>el.textContent).join(' ')))
            fail('افتح نموذج إضافة المستفيد أولًا. لم أتمكن من تمييزه في هذه الصفحة.');
        const bankValue = id => {
            const el = scope.querySelector('#' + id) ||
                scope.querySelector('input[name="' + id + '" i],input[name="beneficiary.' + id + '" i]');
            return clean(el?.value ?? el?.textContent);
        };
        function rejectPreviousBank() {
            if (bankValue('bankName') || bankValue('bankCity') || clean(get('swift')?.value))
                fail('ابدأ بنموذج فارغ من السويفت وبيانات البنك السابقة.');
        }
        function check() {
            if (token !== generation) fail(stopReason || 'أُلغيت التعبئة.');
            if (!onSchedule()) fail('انتهت ساعات التعبئة المحددة في التوقيت.');
            if (routeKey() !== route) fail('انتقلت إلى صفحة مختلفة. افتح نموذج المستفيد مجددًا.');
            if (!scope.isConnected || !country.isConnected) fail('لم يعد نموذج المستفيد متصلًا بالصفحة.');
        }
        // قد يستبدل الموقع النموذج كاملًا بعد اختيار الدولة، لا سيما عند تحميل العملة.
        function reconnect() {
            if (token !== generation || !onSchedule()) check();
            const nextRoute = routeKey();
            const moved = nextRoute !== route;
            if (moved && (!initialLabel || swiftEntered ||
                !/beneficiar/i.test(location.pathname + location.hash.split('?')[0])))
                fail('انتقلت إلى صفحة مختلفة. افتح نموذج المستفيد مجددًا.');
            if (!moved && scope.isConnected && country.isConnected && (country.form || document) === scope)
                return true;
            const next = field('country',scope.isConnected ? scope : document);
            if (!next) return false;
            const form = next.form || document;
            if (identity(next) !== countryId || identity(form) !== formId)
                fail('ظهر نموذج مختلف عن نموذج المستفيد الذي بدأت فيه.');
            if (initialLabel) {
                const opt = selected(next);
                if (!opt?.value) return false;
                const label = norm(countryLabel(opt));
                const sameCountry = label === initialLabel || (region(initialLabel) && region(initialLabel) === countryCode(opt));
                if (!sameCountry && !(swiftEntered && matchesCountry(opt)))
                    fail('تغيّرت الدولة عند تحديث النموذج. راجع الدولة المختارة.');
            }
            if (swiftEntered && !swiftMatches(form,data.swift)) return false;
            for (const [key,value] of completed) {
                if (!same(key,field(key,form)?.value,value)) fail('تغيّر حقل ' + labels[key] + ' عند تحديث النموذج.');
            }
            if (moved && !field('currency',form)) return false;
            scope = form;
            country = next;
            route = nextRoute;
            return true;
        }
        async function wait(read, message, stable = 350, timeout = 14000) {
            const start = performance.now();
            let last, since, connected;
            while (performance.now() - start < timeout) {
                connected = reconnect();
                if (!connected) {
                    last = null;
                    await delay(120);
                    continue;
                }
                check();
                const result = read();
                if (!result || result !== last) since = performance.now();
                else if (performance.now() - since >= stable) return result;
                last = result;
                await delay(120);
            }
            if (!connected && swiftEntered) fail('لم يكتمل التحقق من السويفت والفرع بعد تحديث النموذج.');
            if (!connected) fail('لم يكتمل تحديث نموذج المستفيد. تحقق من الدولة والحقول الظاهرة.');
            if (swiftEntered && !swiftMatches(scope,data.swift)) fail('لم يكتمل التحقق من السويفت والفرع. راجع الحقلين.');
            fail(message);
        }
        function assertSwift() {
            if (!swiftMatches(scope,data.swift)) fail('راجع السويفت والفرع في النموذج.');
        }
        check();
        rejectPreviousBank();
        inspect(get,data,'initial');
        if (country.matches(':disabled') || ![...country.options].some(available)) {
            await wait(() => country.isConnected && !country.matches(':disabled') &&
                [...country.options].some(available),'لم تجهز قائمة الدول.');
        }
        const direct = findCountry(country,data.country);
        const fallback = !direct;
        const choice = direct || findCountry(country,'الصين');
        if (!choice) fail('تعذّر العثور على الدولة وخيار الصين في القائمة.');
        const wanted = region(data.country) || (fallback ? data.swift.slice(4,6) : countryCode(choice));
        const originalLabel = norm(countryLabel(choice));
        const matchesCountry = o => !!o && !!o.value && (wanted ? countryCode(o) === wanted : norm(countryLabel(o)) === originalLabel);
        const expectedLabel = namesAr.get(wanted) || wanted || countryLabel(choice);
        const note = fallback ? 'اختيرت الصين مؤقتًا. ' : '';
        status('٢ من ٥ · ' + (fallback ? note : 'الدولة — ' + countryLabel(choice) + '. ') + 'بانتظار العملة واختيار USD…');
        initialLabel = originalLabel;
        const initialCountryMatches = () => {
            const opt = selected(get('country'));
            return !!opt?.value && (norm(countryLabel(opt)) === originalLabel ||
                (region(originalLabel) && countryCode(opt) === region(originalLabel)));
        };
        setOption(country,choice,!get('currency') || !editable(get('swift')));
        function usdReady() {
            const select = get('currency');
            if (!select || (select.matches(':disabled') && !usdOption(selected(select)))) return null;
            const options = [...select.options].filter(usdOption);
            if (options.length > 1) fail('يوجد أكثر من خيار للدولار الأمريكي.');
            return options[0];
        }
        async function chooseUSD(beforeSwift) {
            const option = await wait(usdReady,'تعذّر تحديد الدولار الأمريكي USD. راجع العملة.');
            const select = get('currency');
            check();
            if (beforeSwift && !initialCountryMatches()) fail('تغيّرت الدولة قبل إدخال السويفت.');
            if (option.parentElement?.closest('select') !== select) fail('تغيّرت قائمة العملات. أعد المراجعة.');
            const notify = beforeSwift && !editable(get('swift')) && !select.matches(':disabled');
            if (selected(select) !== option || notify) setOption(select,option,notify);
            await wait(() => usdOption(selected(get('currency'))),'لم يستقر اختيار USD.',400,4000);
        }
        await chooseUSD(true);
        status('٣ من ٥ · تم اختيار USD. بانتظار حقل السويفت…');
        const swift = await wait(() => {
            const el = get('swift');
            return editable(el) ? el : null;
        }, 'لم يظهر حقل سويفت قابل للإدخال بعد اختيار الدولة والعملة.', 160);
        check();
        if (!initialCountryMatches() || !usdOption(selected(get('currency'))))
            fail('تغيّرت الدولة أو العملة قبل إدخال السويفت.');
        rejectPreviousBank();
        inspect(get,data,'initial');
        if (swift.maxLength >= 0 && data.swift.length > swift.maxLength) fail('السويفت أطول من الحد المسموح في الحقل.');
        status('٣ من ٥ · ' + note + 'إدخال السويفت وانتظار اسم البنك ومدينة البنك وتأكيد الدولة…');
        swiftEntered = true;
        setInput(swift,data.swift,true);
        const readBank = () => {
            const opt = selected(get('country'));
            const name = bankValue('bankName'), city = bankValue('bankCity');
            if (!name || !city || !matchesCountry(opt) || !swiftMatches(scope,data.swift)) return null;
            return JSON.stringify([name,city,opt.value,countryLabel(opt)]);
        };
        const bank = await wait(readBank, note + 'لم يتأكد اسم البنك ومدينة البنك والدولة المتوقعة (' +
            expectedLabel + ') بعد السويفت. راجع النموذج.', 650);
        assertSwift();
        status('٤ من ٥ · ' + note + 'الدولة بعد السويفت — ' + countryLabel(selected(get('country'))) + '. التحقق من USD…');
        if (!usdOption(selected(get('currency')))) await chooseUSD(false);
        function confirm() {
            check();
            assertSwift();
            if (readBank() !== bank) fail('تغيّرت الدولة أو بيانات البنك بعد السويفت.');
            if (!usdOption(selected(get('currency')))) fail('تغيّرت العملة بعد اختيار USD.');
        }
        confirm();
        inspect(get,data,'initial');
        for (const key of details) {
            const value = key === 'short' ? data.short || data.name : data[key];
            if (!value) continue;
            status('٥ من ٥ · تعبئة ' + labels[key] + '…');
            const input = await wait(() => {
                confirm();
                const el = get(key);
                return editable(el) || (el && same(key,el.value,value)) ? el : null;
            },'لم يجهز حقل ' + labels[key] + '.',100);
            confirm();
            inspect(get,data,'initial');
            if (!same(key,input.value,value)) setInput(input,value);
            await delay(100);
            if (!reconnect()) fail('لم يكتمل تحديث النموذج بعد إدخال ' + labels[key] + '.');
            if (!same(key,get(key)?.value,value)) fail('لم يستقر حقل ' + labels[key] + ' بعد التعبئة.');
            completed.set(key,value);
        }
        await delay(450);
        confirm();
        const final = inspect(get,data,'verify');
        const skipped = final.skipped.length ? '\nبقي فارغًا — ' + final.skipped.join('، ') : '';
        return note + 'الدولة النهائية — ' + countryLabel(selected(get('country'))) + ' · USD\n' +
            'تمت مراجعة السويفت وحقول ' + final.plan.map(item => labels[item.key]).join('، ') +
            '.' + skipped + '\nراجع اسم البنك والحساب بنفسك قبل الحفظ. لم يتم الحفظ.';
    }

    const scheduleKey = 'autofill_schedule_week_v3', positionKey = 'autofill_icon_position';
    const weekdays = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    const defaults = day => ({start:'09:00',end:day===5 ? '17:30' : day===6 ? '17:00' : '16:30'});
    const validTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
    const validDay = d => validTime(d?.start) && validTime(d?.end) && d.start < d.end;
    function load(key) {
        try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
    }
    const week = load(scheduleKey), legacy = load('autofill_schedule_config');
    const schedule = weekdays.map((_,i) => validDay(week?.[i]) ? week[i] : validDay(legacy) ? {...legacy} : defaults(i));
    function onSchedule() {
        const now = new Date(), day = schedule[now.getDay()];
        const time = [now.getHours(),now.getMinutes()].map(n => String(n).padStart(2,'0')).join(':');
        return time >= day.start && time <= day.end;
    }
    const host = document.createElement('div');
    host.id = 'tampermonkey-floating-root';
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:block;width:max-content;direction:rtl';
    const shadow = host.attachShadow({mode:'closed'});
    const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    const paper = icon('M13 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7 M8 9h3 M8 13h1 M13 12l-1 4 4-1 6-7-3-3z');
    shadow.innerHTML = `
        <style>
        :host{--ink:#193c35;--muted:#536c65;--line:#d6e1dc;--accent:#226453;--wash:#f3f7f5;--vw:100vw;--vh:100vh}
        *{box-sizing:border-box;font:13px/1.55 "Segoe UI",Tahoma,Arial,sans-serif;color:var(--ink)}
        [hidden],#msg:empty{display:none!important}
        svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;color:inherit;pointer-events:none;flex:none}
        button,select,input,textarea{margin:0;border:0;border-radius:7px;background:transparent}
        button{display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;padding:0;color:var(--muted);user-select:none}
        button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible,#handle:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
        button:hover,button[aria-expanded=true]{background:var(--wash);color:var(--ink)}
        button:disabled{opacity:.46;cursor:default}
        #open,#handle{touch-action:none;user-select:none;cursor:grab;-webkit-touch-callout:none}
        #open{height:34px;width:32px;border-radius:10px;background:#fff;border:1px solid #b9cdc5;
            color:#2a554b;opacity:.6;box-shadow:0 1px 4px #103c3312;transition:opacity .15s}
        #open:hover,#open:focus-visible,:host([moving]) #open{opacity:1}
        :host([moving]) #open,:host([moving]) #handle{cursor:grabbing}
        :host([draft]) #open::after{content:"";width:5px;height:5px;position:absolute;top:4px;right:4px;background:var(--accent);border-radius:50%}
        section{width:min(302px,calc(var(--vw) - 12px));max-height:calc(var(--vh) - 12px);overflow:auto;overscroll-behavior:contain;
            background:white;border:1px solid var(--line);border-radius:13px;box-shadow:0 3px 15px #142f2717,0 1px 3px #142f2709;
            padding:0 11px 11px;scrollbar-width:thin;color-scheme:light;scrollbar-color:#b7c9c1 transparent}
        header,.row,#handle{display:flex;align-items:center}
        header{position:sticky;top:0;background:#fff;z-index:1;min-height:42px;gap:1px;margin:0 -4px}
        #handle{flex:1;align-self:stretch;gap:7px;border-radius:6px;padding:0 4px}
        #handle svg{width:13px;color:#8fa69e;stroke-width:3.4}
        strong{font-size:14px;font-weight:600;white-space:nowrap}
        header button{width:29px;height:29px;flex:none}
        #close:hover,#cancel{color:#933c33;background:#fcf2ef}
        textarea{display:block;width:100%;height:103px;min-height:68px;max-height:max(78px,calc(var(--vh) - 154px));resize:vertical;
            border:1px solid var(--line);border-radius:8px;background:#fbfcfb;padding:8px 10px;line-height:1.65;scrollbar-width:thin;white-space:pre-wrap}
        textarea:focus-visible{outline:0;border-color:#79a69a;background:#fff;box-shadow:0 0 0 2px #eaf3ef}
        textarea::placeholder{color:#687d77;opacity:1}
        .row{gap:8px;margin-top:9px}
        .row button,#save,#cancel{height:33px;font-weight:600}
        #start,#save{background:var(--accent);color:white;flex:1}
        #start:hover,#save:hover{background:#194e41}
        #start bdi{font:600 11px "Segoe UI",Arial;color:#fff;opacity:.87;border-right:1px solid #ffffff55;padding-right:9px;margin-right:4px}
        #clear{padding:0 10px}#clear svg{width:15px}
        #settings{padding-top:1px}.times{display:grid;gap:7px;grid-template-columns:1fr 1fr}
        label{display:block;font-size:12px;color:var(--muted)}input,select{display:block;width:100%;min-width:0;border:1px solid var(--line);padding:5px 7px;background:white;margin:3px 0 6px}
        #save{width:100%;margin-top:3px}
        small{display:block;color:var(--muted);font-size:12px;margin-top:7px;line-height:1.65}
        #info{padding-top:7px;border-top:1px solid var(--line)}
        #version{color:var(--muted);font-size:11px;direction:ltr;display:inline-block}
        #offHours{margin:0;padding:8px;background:var(--wash);border-radius:7px}
        #msg{white-space:pre-line;overflow-wrap:anywhere;color:var(--ink);background:var(--wash);border-radius:7px;padding:8px 10px;margin-top:8px;font-size:12px;line-height:1.7}
        #msg.error{color:#86372d;background:#fcf2ef}
        #working{display:flex;align-items:center;gap:10px}
        #working progress{flex:1;min-width:0;height:5px;border:0;border-radius:4px;accent-color:var(--accent);background:var(--wash);overflow:hidden}
        progress::-webkit-progress-bar{background:var(--wash)}progress::-webkit-progress-value{background:var(--accent)}
        #cancel{padding:0 12px;height:28px}
        @media(pointer:coarse){#open{width:40px;height:40px}header button{width:35px;height:39px}textarea,input,select{font-size:16px}
            .row button,#save,#cancel{height:39px}header{min-height:48px}}
        @media(max-width:280px){#handle svg{display:none}strong{font-size:12px}header button{width:26px}#clear svg{display:none}}
        @media(prefers-reduced-motion:reduce){#open{transition:none}}
        </style>
        <button type="button" id="open" aria-label="مساعد المستفيد" title="مساعد المستفيد · اسحب للتحريك أو اضغط للفتح">${paper}</button>
        <section dir="rtl" role="dialog" aria-label="مساعد المستفيد" hidden>
          <header>
            <div id="handle" tabindex="0" title="اسحب لتحريك النافذة أو استخدم الأسهم" aria-label="تحريك النافذة بالأسهم">
              ${icon('M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1')}
              <strong>مساعد المستفيد</strong>
            </div>
            <button id="gear" type="button" title="توقيت التعبئة" aria-label="توقيت التعبئة" aria-expanded="false" aria-controls="settings">${icon('M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2')}</button>
            <button type="button" id="mini" title="تصغير مع الاحتفاظ بالنص (Esc)" aria-label="تصغير">${icon('M5 15h14')}</button>
            <button type="button" id="close" title="إغلاق ومسح النص" aria-label="إغلاق ومسح النص">${icon('M6 6l12 12M18 6 6 18')}</button>
          </header>
          <div id="settings" hidden>
            <label>توقيت التعبئة حسب ساعة الجهاز<select id="day"></select></label>
            <div class="times">
              <label>من<input type="time" id="from"></label>
              <label>إلى<input type="time" id="to"></label>
            </div>
            <button type="button" id="save">حفظ توقيت اليوم المحدد</button>
            <small id="info">عند تعذّر مطابقة البلد، يختار المساعد الصين مؤقتًا ثم يتحقق من الدولة بعد السويفت. يقتصر العنوان على أول 35 خانة.</small>
            <small>مساعد المستفيد · الإصدار <span id="version">3.3.2</span></small>
          </div>
          <small id="offHours" hidden>خارج ساعات التعبئة. اضغط على الساعة لتعديل التوقيت.</small>
          <div id="entry">
            <textarea id="data" spellcheck="false" autocomplete="off" aria-label="بيانات المستفيد"
              placeholder="الصق بيانات المستفيد هنا&#10;كل حقل في سطر مستقل"></textarea>
            <div class="row">
              <button type="button" id="start">تعبئة ومراجعة <bdi>USD</bdi></button>
              <button type="button" id="clear" title="مسح النص">${icon('M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7')}مسح</button>
            </div>
          </div>
          <div id="working" hidden><progress max="5" value="1" aria-label="تقدم التعبئة"></progress><button type="button" id="cancel">إيقاف</button></div>
          <div role="status" aria-live="polite" id="msg"></div>
        </section>`;
    const ui = id => shadow.getElementById(id);
    const panel = shadow.querySelector('section');
    function status(message, error = false) {
        ui('msg').className = error ? 'error' : '';
        ui('msg').textContent = message;
        const step = '٠١٢٣٤٥'.indexOf(message[0]);
        if (busy && step > 0) shadow.querySelector('progress').value = step;
        if (message && !panel.hidden) requestAnimationFrame(() => {
            if (!panel.hidden) panel.scrollTop = panel.scrollHeight;
        });
    }
    // نحفظ موضعًا نسبيًا فقط، كي يبقى الوصول للأداة ممكنًا بعد تغيير حجم الشاشة.
    const clamp = (v,max) => Math.max(0,Math.min(v,max));
    const old = load(positionKey);
    const ratio = (value,px,range,fallback) => Number.isFinite(value) ? clamp(value,1) :
        /^\d+(\.\d+)?px$/.test(px) ? clamp(parseFloat(px)/Math.max(1,range),1) : fallback;
    let rx = ratio(old?.rx,old?.left,innerWidth-42,0);
    let ry = ratio(old?.ry,old?.top,innerHeight-44,.5);
    let x=0,y=0, frame=0, drag=null, preventOpen=false, tapTimer=0;
    function bounds() {
        const v=window.visualViewport;
        return {left:(v?.offsetLeft || 0)+6,top:(v?.offsetTop || 0)+6,
            w:Math.max(0,(v?.width || innerWidth)-host.offsetWidth-12),
            h:Math.max(0,(v?.height || innerHeight)-host.offsetHeight-12)};
    }
    function draw() {
        host.style.left = Math.round(x)+'px';
        host.style.top = Math.round(y)+'px';
    }
    function place() {
        if (drag) return;
        const b=bounds();
        x=b.left+b.w*rx; y=b.top+b.h*ry;
        draw();
    }
    function resize() {
        const v=window.visualViewport;
        host.style.setProperty('--vw',(v?.width || innerWidth)+'px');
        host.style.setProperty('--vh',(v?.height || innerHeight)+'px');
        place();
    }
    function moveTo(left,top,b,snap=false) {
        const edge=(value,size)=>snap && size>28 && value<12 ? 0 :
            snap && size>28 && size-value<12 ? size : clamp(value,size);
        x=b.left+edge(left-b.left,b.w);
        y=b.top+edge(top-b.top,b.h);
    }
    function remember(b) {
        if(b.w) rx=clamp((x-b.left)/b.w,1);
        if(b.h) ry=clamp((y-b.top)/b.h,1);
        try { localStorage.setItem(positionKey,JSON.stringify({rx,ry})); } catch {}
    }
    function finishDrag(e) {
        if (!drag || (e?.pointerId!=null && drag.id!==e.pointerId)) return;
        const d=drag;
        drag=null;
        host.removeAttribute('moving');
        cancelAnimationFrame(frame);
        frame=0;
        if (d.el.hasPointerCapture(d.id)) d.el.releasePointerCapture(d.id);
        if (d.moved) {
            preventOpen=d.el===ui('open');
            const b=bounds();
            moveTo(x,y,b,true);
            remember(b);
        } else if (d.el===ui('open') && e?.type==='pointerup' && e.pointerType==='touch') {
            // بعض المتصفحات لا ترسل click عند النقر مباشرة بعد السحب.
            tapTimer=setTimeout(()=>{
                if (panel.hidden && !drag && !preventOpen) ui('open').click();
            },180);
        }
        place();
    }
    for (const el of [ui('open'),ui('handle')]) {
        el.onpointerdown = e => {
            if (drag || e.button!==0 || !e.isPrimary) return;
            clearTimeout(tapTimer);
            preventOpen=false;
            drag={id:e.pointerId,el,x:e.clientX,y:e.clientY,left:x,top:y,b:bounds(),moved:false};
            el.setPointerCapture(e.pointerId);
        };
        el.onpointermove = e => {
            if (!drag || e.pointerId!==drag.id) return;
            const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
            if (!drag.moved && Math.hypot(dx,dy)<(e.pointerType==='touch'?7:4)) return;
            if (!drag.moved) host.setAttribute('moving','');
            drag.moved=true;
            moveTo(drag.left+dx,drag.top+dy,drag.b);
            if (!frame) frame=requestAnimationFrame(()=>{frame=0;draw()});
        };
        el.onpointerup=el.onpointercancel=el.onlostpointercapture=finishDrag;
        el.onkeydown=e=>{
            const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
            const dir=dirs[e.key];
            if (!dir || drag) return;
            e.preventDefault();
            const step=e.shiftKey?24:4, b=bounds();
            moveTo(x+dir[0]*step,y+dir[1]*step,b);
            remember(b);
            draw();
        };
    }
    new ResizeObserver(place).observe(host);
    window.addEventListener('blur',finishDrag);
    window.addEventListener('resize',resize);
    window.visualViewport?.addEventListener('resize',resize);
    window.visualViewport?.addEventListener('scroll',place);
    let lastRoute=routeKey();
    function layout() {
        const allowed=onSchedule(), settings=!ui('settings').hidden;
        ui('entry').hidden=busy || !allowed || settings;
        ui('offHours').hidden=allowed || busy || settings;
        ui('working').hidden=!busy;
        ui('gear').setAttribute('aria-expanded',String(settings));
        ui('open').hidden=!panel.hidden;
        host.toggleAttribute('draft',panel.hidden && !!ui('data').value);
        place();
    }
    function collapse(clear) {
        if (busy) return;
        clearTimeout(tapTimer);
        const hadFocus=shadow.activeElement && !panel.hidden;
        finishDrag();
        panel.hidden=true;
        ui('settings').hidden=true;
        if (clear) { ui('data').value=''; status(''); }
        layout();
        if(hadFocus) ui('open').focus({preventScroll:true});
    }
    function refresh() {
        const allowed=onSchedule();
        if (lastRoute!==routeKey()) {
            if (!busy) collapse(true);
            lastRoute=routeKey();
        }
        if (!host.isConnected && document.body) { document.body.append(host); resize(); }
        if (!allowed && !busy) ui('data').value='';
        layout();
    }
    function showHours() {
        const day=schedule[ui('day').selectedIndex];
        ui('from').value=day.start;
        ui('to').value=day.end;
    }
    weekdays.forEach(day=>ui('day').add(new Option(day)));
    ui('day').onchange=showHours;
    function openHours() {
        ui('settings').hidden=false;
        ui('day').selectedIndex=new Date().getDay();
        showHours();
        status('');
        layout();
    }
    function focusEntry() {
        if (!ui('entry').hidden && !matchMedia('(pointer:coarse)').matches)
            ui('data').focus({preventScroll:true});
        else ui('gear').focus({preventScroll:true});
    }
    ui('open').onclick=e=>{
        clearTimeout(tapTimer);
        if(!panel.hidden) return;
        if(preventOpen && e.detail){preventOpen=false;return}
        refresh();
        panel.hidden=false;
        layout();
        focusEntry();
    };
    ui('close').onclick=()=>collapse(true);
    ui('mini').onclick=()=>collapse(false);
    ui('gear').onclick=()=>{
        if(ui('settings').hidden) openHours();
        else {ui('settings').hidden=true;status('');layout();focusEntry()}
    };
    shadow.addEventListener('keydown',e=>{
        e.stopPropagation();
        if(e.key==='Escape' && !busy && !panel.hidden) {
            e.preventDefault();
            if(!ui('settings').hidden) ui('gear').click();
            else collapse(false);
        }
    });
    window.addEventListener('keydown',e=>{
        if (e.altKey && e.shiftKey && e.code==='KeyF' && !busy) {
            refresh();
            panel.hidden=false;
            openHours();
        }
    });
    ui('save').onclick=()=>{
        const day={start:ui('from').value,end:ui('to').value};
        if(!validDay(day)) return status('اختر وقت نهاية بعد وقت البداية في اليوم نفسه.',true);
        const index=ui('day').selectedIndex;
        const updated=schedule.slice();
        updated[index]=day;
        try { localStorage.setItem(scheduleKey,JSON.stringify(updated)); }
        catch { return status('تعذّر حفظ التوقيت في المتصفح.',true); }
        schedule[index]=day;
        ui('settings').hidden=true;
        status('تم حفظ توقيت '+weekdays[index]+' فقط.');
        refresh();
    };
    ui('clear').onclick=()=>{ui('data').value='';status('');focusEntry()};
    ui('cancel').onclick=()=>{stopReason='أُلغيت التعبئة بزر الإيقاف.';generation++;status('جارٍ الإيقاف…')};
    function lock(value) {
        busy=value;
        for (const id of ['start','clear','gear','save','close','mini','data']) ui(id).disabled=value;
        ui('settings').hidden=true;
        layout();
    }
    ui('start').onclick = async () => {
        if (busy || !onSchedule()) return;
        stopReason = '';
        lastRoute = routeKey();
        lock(true);
        ui('settings').hidden = true;
        status('١ من ٥ · التحقق من النص والنموذج…');
        try {
            const summary = await fill(ui('data').value,++generation);
            ui('data').value = '';
            status('✓ ' + summary);
        } catch (err) {
            if (routeKey() !== lastRoute || /انتقلت إلى صفحة|ظهر نموذج مختلف/.test(err?.message)) ui('data').value = '';
            status((err?.name === 'Error' ? err.message : 'تعذّرت قراءة النموذج.') +
                '\nتوقفت التعبئة. راجع أي حقول تغيّرت قبل إعادة المحاولة.',true);
        } finally { lastRoute = routeKey(); lock(false); }
    };
    window.addEventListener('pagehide',() => { clearTimeout(tapTimer); stopReason = 'أُغلقت صفحة المستفيد.'; generation++; ui('data').value = ''; host.removeAttribute('draft'); });
    refresh();
    place();
    setInterval(()=>{
        if (!host.isConnected || lastRoute!==routeKey() || ui('offHours').hidden!==onSchedule()) refresh();
    },1000);
})();
