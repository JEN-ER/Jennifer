/* ===== Ambient Sound Engine ===== */
const AmbientSound = (function() {
    let audioCtx = null;
    let masterGain, currentNodes = [];
    let isMuted = false;
    let currentWeather = 'default';
    let targetVolume = 0.08;

    function init() {
        if (audioCtx) return;
        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            masterGain = audioCtx.createGain();
            masterGain.gain.value = 0;
            masterGain.connect(audioCtx.destination);
            // Fade in
            masterGain.gain.setTargetAtTime(targetVolume, audioCtx.currentTime, 3);
        } catch(e) { console.log('Audio not supported'); }
    }

    function stopAll() {
        currentNodes.forEach(n => {
            try { n.osc && n.osc.stop(); n.noise && n.noise.stop(); } catch(e) {}
        });
        currentNodes = [];
    }

    function createOsc(freq, type, gainVal, detune = 0) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        osc.detune.value = detune;
        gain.gain.value = gainVal;
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        return { osc, gain };
    }

    function createNoise(gainVal, filterFreq = 800) {
        const bufferSize = audioCtx.sampleRate * 2;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * 0.3;
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = filterFreq;
        const gain = audioCtx.createGain();
        gain.gain.value = gainVal;
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        noise.start();
        return { noise, gain, filter };
    }

    // Gentle LFO modulation
    function addLFO(targetParam, rate, depth, baseValue) {
        const lfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
        lfo.frequency.value = rate;
        lfoGain.gain.value = depth;
        lfo.connect(lfoGain);
        lfoGain.connect(targetParam);
        if (baseValue !== undefined) targetParam.value = baseValue;
        lfo.start();
        return { lfo, lfoGain };
    }

    // Nature white noise: wind + rustling leaves
    function createNatureAmbience(intensity = 0.5) {
        const nodes = [];
        // Wind: very low filtered noise
        const windNoise = createNoise(0.025 * intensity, 200);
        // Rustling leaves: higher filtered noise modulated
        const leafNoise = createNoise(0.015 * intensity, 800);
        // Gentle LFO on leaf noise filter for rustling variation
        if (leafNoise.filter) {
            addLFO(leafNoise.filter.frequency, 0.3 + Math.random() * 0.5, 200, 800);
        }
        nodes.push(windNoise, leafNoise);
        return nodes;
    }

    function playSunny() {
        const nodes = [];
        nodes.push(createOsc(261.6, 'sine', 0.08));
        nodes.push(createOsc(329.6, 'sine', 0.05, 5));
        nodes.push(createOsc(392.0, 'sine', 0.04, -3));
        nodes.push(...createNatureAmbience(0.6));
        addLFO(masterGain.gain, 0.1, 0.012, targetVolume);
        currentNodes = nodes;
    }

    function playCloudy() {
        const nodes = [];
        nodes.push(createOsc(261.6, 'triangle', 0.06));
        nodes.push(createOsc(349.2, 'triangle', 0.04, 3));
        nodes.push(createOsc(392.0, 'sine', 0.04, -2));
        nodes.push(...createNatureAmbience(0.8));
        addLFO(masterGain.gain, 0.08, 0.01, targetVolume);
        currentNodes = nodes;
    }

    function playRainy() {
        const nodes = [];
        nodes.push(createOsc(261.6, 'sine', 0.05));
        nodes.push(createOsc(311.1, 'sine', 0.04, 2));
        nodes.push(createOsc(392.0, 'sine', 0.03));
        // Stronger noise for rain
        nodes.push(createNoise(0.06, 400));
        nodes.push(createNoise(0.04, 900));
        nodes.push(...createNatureAmbience(1.2));
        addLFO(masterGain.gain, 0.15, 0.012, targetVolume);
        currentNodes = nodes;
    }

    function playSnowy() {
        const nodes = [];
        nodes.push(createOsc(523.2, 'sine', 0.04));
        nodes.push(createOsc(659.3, 'sine', 0.03, 8));
        nodes.push(createOsc(784.0, 'sine', 0.02, -5));
        nodes.push(createNoise(0.015, 2500));
        nodes.push(...createNatureAmbience(0.3));
        addLFO(masterGain.gain, 0.05, 0.008, targetVolume);
        currentNodes = nodes;
    }

    function playNight() {
        const nodes = [];
        nodes.push(createOsc(130.8, 'sine', 0.05));
        nodes.push(createOsc(196.0, 'sine', 0.04, 10));
        nodes.push(createOsc(261.6, 'triangle', 0.02, -8));
        nodes.push(...createNatureAmbience(0.4));
        addLFO(masterGain.gain, 0.04, 0.01, targetVolume * 0.8);
        currentNodes = nodes;
    }

    function playDefault() {
        const nodes = [];
        nodes.push(createOsc(261.6, 'sine', 0.07));
        nodes.push(createOsc(392.0, 'sine', 0.05, 3));
        nodes.push(...createNatureAmbience(0.7));
        addLFO(masterGain.gain, 0.06, 0.01, targetVolume);
        currentNodes = nodes;
    }

    const weatherMap = {
        sunny: playSunny, cloudy: playCloudy, rainy: playRainy,
        snowy: playSnowy, night: playNight, default: playDefault
    };

    function switchWeather(weather) {
        if (!audioCtx || weather === currentWeather) return;
        currentWeather = weather;
        if (isMuted) return;

        // Quick fade out
        masterGain.gain.setTargetAtTime(0.001, audioCtx.currentTime, 0.5);
        setTimeout(() => {
            stopAll();
            const fn = weatherMap[weather] || playDefault;
            fn();
            masterGain.gain.setTargetAtTime(targetVolume, audioCtx.currentTime, 1.5);
        }, 600);
    }

    function toggleMute() {
        if (!audioCtx) { init(); return; }
        isMuted = !isMuted;
        if (isMuted) {
            masterGain.gain.setTargetAtTime(0.001, audioCtx.currentTime, 0.8);
        } else {
            stopAll();
            const fn = weatherMap[currentWeather] || playDefault;
            fn();
            masterGain.gain.setTargetAtTime(targetVolume, audioCtx.currentTime, 1.5);
        }
        return isMuted;
    }

    return { init, switchWeather, toggleMute, isMuted: () => isMuted };
})();

/* ===== Cover Sunlight Particles ===== */
(function initCoverParticles() {
    const container = document.getElementById('coverParticles');
    if (!container) return;
    for (let i = 0; i < 40; i++) {
        const p = document.createElement('div');
        p.className = 'cover-particle';
        p.style.left = Math.random() * 100 + '%';
        p.style.width = (1.5 + Math.random() * 3.5) + 'px';
        p.style.height = p.style.width;
        p.style.animationDuration = (8 + Math.random() * 18) + 's';
        p.style.animationDelay = Math.random() * 16 + 's';
        p.style.opacity = (0.2 + Math.random() * 0.4);
        container.appendChild(p);
    }
})();

/* ===== Cover Animation ===== */
(function initCover() {
    const cover = document.getElementById('cover');
    const app = document.getElementById('app');
    if (!cover) return;

    function dismissCover() {
        cover.classList.add('hidden');
        app.style.display = 'block';
        AmbientSound.init();
        updateHealingText('default');
        renderSchedule();
        renderTodos();
        renderAlarms();
    }

    // Click or tap to dismiss
    cover.addEventListener('click', dismissCover);
    // Auto-dismiss after 4 seconds if no interaction
    setTimeout(() => {
        if (!cover.classList.contains('hidden')) dismissCover();
    }, 5000);
})();

/* ===== Mood Select ===== */
const MOOD_QUOTES = {
    '😊': 'Sunshine in my soul',
    '😌': 'Peace flows within',
    '⚡': 'Ready to conquer',
    '😴': 'Rest is essential',
    '🌧️': 'After rain comes light',
    '🎨': 'Creativity blooms',
    '📚': 'Deep in the flow',
    '🎵': 'Melody heals all',
};

function selectMood(emoji, label, btn) {
    // Update right side display
    const emojiEl = document.getElementById('moodEmoji');
    const labelEl = document.getElementById('moodLabel');
    const quoteEl = document.getElementById('moodQuote');
    if (emojiEl) emojiEl.textContent = emoji;
    if (labelEl) labelEl.textContent = label;
    if (quoteEl) quoteEl.textContent = MOOD_QUOTES[emoji] || '';

    // Update floating bar active state
    document.querySelectorAll('.mood-dot').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    localStorage.setItem('app_mood', JSON.stringify({ emoji, label }));
}

/* ===== Healing Weather Texts ===== */
const HEALING_TEXTS = {
    sunny: [
        '要像太阳一样有起有落不失光彩',
        '心如花向阳而生',
        '遇到那束光 或早或晚',
        '去更远的地方见更亮的光',
        '在这个发霉的世界我想被阳光晒透',
        '前行必有曙光',
        '人终向前走花自向阳生',
        '画自己喜欢的画 别停笔小艺术家',
        '向上的生命力比皮囊更有杀伤力',
        '万物与我都是自由诗',
    ],
    cloudy: [
        '允许一切如其所是 然后记得勇敢',
        '先有自我 才无枷锁',
        '最好的升华是沉淀自己',
        '听一万种声音只成为自己',
        '自己的感受永远置顶页',
        '一条路走到黑 无味也无畏',
        '可以脆弱可以是不完美的',
        '世界巨大我以渺小来爱它',
        '追风赶月莫停留',
        '不为人知的角落开满了花',
    ],
    rainy: [
        '生命如暗室 不妨我明写春诗',
        '放过自己和过往一笔勾销',
        '我不要短暂的惊鸿',
        '逃离世俗是刻在身体里的史诗',
        '人生由我 自在独行 否极泰来',
        '以春为饵 去垂钩新生',
        '任君凭栏我栖春山',
        '我的野心就是自由一生',
        '你当像鸟飞往你的山',
        '妈妈 人生是旷野',
    ],
    snowy: [
        '雪花落得很慢，慢到可以记住每一片。',
        '世界变白了，心也跟着安静了。',
        '雪覆盖了一切，也原谅了一切。',
        '在雪地里写字，写给春天的自己。',
        '冬天说：休息吧，春天会叫醒你。',
    ],
    night: [
        '星星在数，你今天的笑容。',
        '夜深了，月亮替你守着梦。',
        '黑暗不是结束，是另一种开始。',
        '晚安，世界和你都值得。',
        '在梦里，所有的愿望都会实现。',
    ],
    default: [
        '风吹过树梢，带来远方的消息。',
        '此刻的安静，是生活最好的礼物。',
        '你不需要成为别人，你本身就是风景。',
        '森林知道一切答案，只是它选择安静。',
        '慢下来，听听树叶在说什么。',
    ],
};

function updateHealingText(theme) {
    const el = document.getElementById('healingText');
    if (!el) return;
    const texts = HEALING_TEXTS[theme] || HEALING_TEXTS.default;
    const text = texts[Math.floor(Math.random() * texts.length)];

    el.classList.add('fade');
    setTimeout(() => {
        el.innerHTML = text.replace(/\n/g, '<br>');
        el.classList.remove('fade');
    }, 600);
}

/* ===== Mood Picker with Flip ===== */
/* Mood now handled by inline onclick + selectMood() above */

/* ===== Mouse Parallax ===== */
(function initMouseParallax() {
    const forestImg = document.querySelector('.forest-img');
    const particles = document.getElementById('forestParticles');
    if (!forestImg && !particles) return;

    let mouseX = 0, mouseY = 0;
    let targetX = 0, targetY = 0;

    document.addEventListener('mousemove', (e) => {
        targetX = (e.clientX / window.innerWidth - 0.5) * 2;
        targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    });

    window.addEventListener('deviceorientation', (e) => {
        if (e.gamma !== null && e.beta !== null) {
            targetX = Math.max(-1, Math.min(1, e.gamma / 30));
            targetY = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
        }
    }, true);

    function animate() {
        mouseX += (targetX - mouseX) * 0.03;
        mouseY += (targetY - mouseY) * 0.03;
        if (forestImg) {
            forestImg.style.transform = `scale(1.12) translate(${mouseX * 3}%, ${mouseY * 2}%)`;
        }
        if (particles) {
            particles.style.transform = `translate(${mouseX * 5}%, ${mouseY * 4}%)`;
        }
        requestAnimationFrame(animate);
    }
    animate();
})();

/* ===== Forest Particles ===== */
(function initForestParticles() {
    const container = document.getElementById('forestParticles');
    if (!container) return;
    const types = ['leaf', 'light-speck', 'petal'];
    for (let i = 0; i < 35; i++) {
        const particle = document.createElement('div');
        const type = types[Math.floor(Math.random() * types.length)];
        particle.className = 'particle ' + type;
        particle.style.left = Math.random() * 100 + '%';
        particle.style.animationDuration = (12 + Math.random() * 28) + 's';
        particle.style.animationDelay = Math.random() * 25 + 's';
        particle.style.opacity = (0.15 + Math.random() * 0.35);
        container.appendChild(particle);
    }
})();

/* ===== Rain & Snow Canvas Effects ===== */
const WeatherFX = (function() {
    const canvas = document.getElementById('weatherCanvas');
    if (!canvas) return { start: () => {}, stop: () => {} };
    const ctx = canvas.getContext('2d');
    let drops = [], animId = null, effectType = null;

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resize);
    resize();

    function createRaindrop() {
        return {
            x: Math.random() * canvas.width,
            y: Math.random() * -canvas.height,
            len: 10 + Math.random() * 20,
            speed: 10 + Math.random() * 20,
            opacity: 0.25 + Math.random() * 0.45,
            wind: -1.5 + Math.random() * 3,
        };
    }

    function createSnowflake() {
        return {
            x: Math.random() * canvas.width,
            y: Math.random() * -canvas.height,
            r: 1 + Math.random() * 3,
            speed: 0.5 + Math.random() * 2,
            opacity: 0.2 + Math.random() * 0.5,
            wind: -0.5 + Math.random() * 1,
            wobble: Math.random() * Math.PI * 2,
            wobbleSpeed: 0.01 + Math.random() * 0.03,
        };
    }

    function animateRain() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#d8e4f0';
        ctx.lineWidth = 1.2;

        for (let i = 0; i < drops.length; i++) {
            const d = drops[i];
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x + d.wind * 0.5, d.y + d.len);
            ctx.globalAlpha = d.opacity;
            ctx.stroke();

            d.y += d.speed;
            d.x += d.wind * 0.3;
            if (d.y > canvas.height + 20) {
                drops[i] = createRaindrop();
                drops[i].y = -20;
            }
        }
        ctx.globalAlpha = 1;
    }

    function animateSnow() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < drops.length; i++) {
            const s = drops[i];
            ctx.beginPath();
            ctx.arc(s.x + Math.sin(s.wobble) * 20, s.y, s.r, 0, Math.PI * 2);
            ctx.fillStyle = '#fff';
            ctx.globalAlpha = s.opacity;
            ctx.fill();

            s.y += s.speed;
            s.x += s.wind + Math.sin(s.wobble) * 0.3;
            s.wobble += s.wobbleSpeed;
            if (s.y > canvas.height + 10) {
                drops[i] = createSnowflake();
                drops[i].y = -5;
            }
        }
        ctx.globalAlpha = 1;
    }

    function loop() {
        if (effectType === 'rain') animateRain();
        else if (effectType === 'snow') animateSnow();
        animId = requestAnimationFrame(loop);
    }

    const rainAudio = document.getElementById('rainAudio');

    function start(type) {
        stop();
        effectType = type;
        canvas.classList.add('active');
        drops = [];
        const count = type === 'rain' ? 300 : 80;
        for (let i = 0; i < count; i++) {
            drops.push(type === 'rain' ? createRaindrop() : createSnowflake());
            drops[i].y = Math.random() * canvas.height;
        }
        loop();

        if (type === 'rain') {
            if (rainAudio) {
                rainAudio.volume = 0;
                rainAudio.play().catch(() => {});
                let vol = 0;
                const fadeIn = setInterval(() => { vol += 0.05; if (vol >= 0.4) { vol = 0.4; clearInterval(fadeIn); } rainAudio.volume = vol; }, 150);
            }
        }
    }

    function stop() {
        canvas.classList.remove('active');
        if (animId) { cancelAnimationFrame(animId); animId = null; }
        effectType = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (rainAudio && !rainAudio.paused) {
            let vol = rainAudio.volume;
            const fadeOut = setInterval(() => { vol -= 0.04; if (vol <= 0) { vol = 0; clearInterval(fadeOut); rainAudio.pause(); } rainAudio.volume = Math.max(0, vol); }, 120);
        }
    }

    return { start, stop };
})();

/* ===== Text Particle System ===== */
const TextParticles = (function() {
    const canvas = document.getElementById('textParticles');
    if (!canvas) return { update: () => {} };
    const ctx = canvas.getContext('2d');
    let particles = [], animId;
    let theme = 'default';

    const weatherWords = {
        sunny:  ['☀','光','暖','晴','sun','light','warm','golden'],
        cloudy: ['☁','云','雾','柔','mist','soft','grey','drift'],
        rainy:  ['🌧','雨','滴','润','rain','drop','fresh','flow'],
        snowy:  ['❄','雪','冰','净','snow','pure','cold','hush'],
        night:  ['🌙','星','静','夜','moon','star','calm','deep'],
        default:['🌿','风','林','森','leaf','wind','tree','wild'],
    };

    function resize() { canvas.width = canvas.parentElement.offsetWidth; canvas.height = canvas.parentElement.offsetHeight; }
    window.addEventListener('resize', () => { if (canvas.parentElement) resize(); });

    function createParticle() {
        const words = weatherWords[theme] || weatherWords.default;
        const char = words[Math.floor(Math.random() * words.length)];
        const fontSize = 14 + Math.random() * 28;
        return {
            x: Math.random() * canvas.width,
            y: canvas.height + Math.random() * 100,
            text: char,
            size: fontSize,
            speed: 0.3 + Math.random() * 1.2,
            opacity: 0.08 + Math.random() * 0.25,
            wobbleSpeed: 0.005 + Math.random() * 0.02,
            wobbleOffset: Math.random() * Math.PI * 2,
            fontSize,
        };
    }

    function init() {
        resize();
        particles = [];
        const count = 50;
        for (let i = 0; i < count; i++) {
            const p = createParticle();
            p.y = Math.random() * canvas.height;
            particles.push(p);
        }
    }

    function animate() {
        if (!canvas.parentElement || canvas.parentElement.offsetWidth === 0) {
            animId = requestAnimationFrame(animate);
            return;
        }
        if (canvas.width !== canvas.parentElement.offsetWidth) resize();

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            ctx.font = `${p.size}px "Cormorant Garamond", "Noto Serif SC", serif`;
            ctx.fillStyle = `rgba(255,255,255,${p.opacity})`;
            const wobbleX = Math.sin(Date.now() * p.wobbleSpeed + p.wobbleOffset) * 12;
            ctx.fillText(p.text, p.x + wobbleX, p.y);

            p.y -= p.speed;
            if (p.y < -40) {
                particles[i] = createParticle();
                particles[i].y = canvas.height + 20;
            }
        }
        animId = requestAnimationFrame(animate);
    }

    function update(newTheme) {
        theme = newTheme;
        // Gradually replace particles with new theme words
        for (let i = 0; i < particles.length; i++) {
            if (Math.random() < 0.3) {
                const words = weatherWords[theme] || weatherWords.default;
                particles[i].text = words[Math.floor(Math.random() * words.length)];
            }
        }
    }

    init();
    animate();

    return { update };
})();

function updateTextParticles(theme) { TextParticles.update(theme); }

/* ===== Locate Me ===== */
async function locateMe() {
    const cityEl = document.getElementById('weatherHeroCity');
    if (cityEl) cityEl.textContent = '定位中...';
    if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const { latitude, longitude } = pos.coords;
                const [weather, city] = await Promise.all([
                    fetchWeather(latitude, longitude),
                    reverseGeocode(latitude, longitude),
                ]);
                if (weather) updateWeatherUI(weather, city);
                else if (cityEl) cityEl.textContent = '定位失败';
            },
            async () => {
                await fallbackWeather();
            },
            { timeout: 8000 }
        );
    } else {
        await fallbackWeather();
    }
}

/* ===== Weather Module ===== */
const WEATHER_THEMES = {
    0: 'sunny', 1: 'sunny', 2: 'cloudy', 3: 'cloudy',
    45: 'cloudy', 48: 'cloudy',
    51: 'rainy', 53: 'rainy', 55: 'rainy',
    61: 'rainy', 63: 'rainy', 65: 'rainy',
    71: 'snowy', 73: 'snowy', 75: 'snowy',
    80: 'rainy', 81: 'rainy', 82: 'rainy',
    85: 'snowy', 86: 'snowy',
    95: 'rainy', 96: 'rainy', 99: 'rainy',
};

const WEATHER_ICONS = {
    0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️',
    45: '🌫️', 48: '🌫️',
    51: '🌦️', 53: '🌧️', 55: '🌧️',
    61: '🌧️', 63: '🌧️', 65: '🌧️',
    71: '🌨️', 73: '🌨️', 75: '❄️',
    80: '🌦️', 81: '🌧️', 82: '⛈️',
    85: '🌨️', 86: '🌨️',
    95: '⛈️', 96: '⛈️', 99: '⛈️',
};

const WEATHER_DESC = {
    0: '晴天', 1: '大部晴朗', 2: '多云', 3: '阴天',
    45: '雾', 48: '雾凇',
    51: '小雨', 53: '中雨', 55: '大雨',
    61: '小雨', 63: '中雨', 65: '大雨',
    71: '小雪', 73: '中雪', 75: '大雪',
    80: '阵雨', 81: '中阵雨', 82: '大阵雨',
    85: '阵雪', 86: '阵雪',
    95: '雷暴', 96: '雷暴伴冰雹', 99: '雷暴伴冰雹',
};

async function fetchWeather(lat, lon) {
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&timezone=auto`;
        const res = await fetch(url);
        return (await res.json()).current_weather;
    } catch { return null; }
}

async function reverseGeocode(lat, lon) {
    // Use the Open-Meteo geocoding search by coordinates approximation
    try {
        const res = await fetch(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(lat.toFixed(2))}&count=1&language=zh&format=json`
        );
        const data = await res.json();
        if (data.results?.length > 0) return data.results[0].name || data.results[0].admin1 || '未知';
    } catch(e) {}

    // Nominatim with proper headers
    try {
        const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&accept-language=zh`,
            { headers: { 'User-Agent': 'MorningMist/1.0' } }
        );
        const json = await res.json();
        const a = json.address || {};
        return a.city || a.town || a.county || a.state || a.province || a.country || await timezoneCity();
    } catch(e) {}

    return await timezoneCity();
}

// Timezone-based city fallback
function timezoneCity() {
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const map = {
            'Asia/Shanghai': '上海', 'Asia/Urumqi': '乌鲁木齐',
            'Asia/Tokyo': '东京', 'Asia/Seoul': '首尔',
            'Asia/Hong_Kong': '香港', 'Asia/Taipei': '台北',
            'Asia/Singapore': '新加坡', 'Asia/Bangkok': '曼谷',
            'Europe/London': '伦敦', 'Europe/Paris': '巴黎',
            'America/New_York': '纽约', 'America/Chicago': '芝加哥',
            'America/Los_Angeles': '洛杉矶', 'America/Toronto': '多伦多',
            'Australia/Sydney': '悉尼', 'Pacific/Auckland': '奥克兰',
        };
        return map[tz] || tz.split('/').pop().replace('_', ' ');
    } catch(e) {}
    return '未知城市';
}

function applyWeatherTheme(weatherCode, isNight) {
    document.body.classList.remove('theme-sunny', 'theme-cloudy', 'theme-rainy', 'theme-snowy', 'theme-night', 'theme-default');
    let theme;
    if (isNight && (weatherCode === 0 || weatherCode === 1)) {
        theme = 'night';
    } else {
        theme = WEATHER_THEMES[weatherCode] || 'default';
    }
    document.body.classList.add('theme-' + theme);

    // Trigger rain/snow effects
    if (theme === 'rainy') {
        WeatherFX.start('rain');
    } else if (theme === 'snowy') {
        WeatherFX.start('snow');
    } else {
        WeatherFX.stop();
    }
}

function updateWeatherUI(weather, cityName) {
    const code = weather.weathercode;
    const hour = new Date().getHours();
    const isNight = hour < 6 || hour >= 20;
    applyWeatherTheme(code, isNight);
    const weatherTheme = WEATHER_THEMES[code] || 'default';
    AmbientSound.switchWeather(isNight && (code === 0 || code === 1) ? 'night' : weatherTheme);

    // Hero page
    const heroIcon = document.getElementById('weatherHeroIcon');
    const heroTemp = document.getElementById('weatherHeroTemp');
    const heroDesc = document.getElementById('weatherHeroDesc');
    const heroCity = document.getElementById('weatherHeroCity');
    const heroWind = document.getElementById('heroWind');
    const heroHumidity = document.getElementById('heroHumidity');
    const heroTime = document.getElementById('heroTime');

    if (heroIcon) heroIcon.textContent = WEATHER_ICONS[code] || '🌤️';
    if (heroTemp) heroTemp.textContent = `${Math.round(weather.temperature)}°`;
    if (heroDesc) heroDesc.textContent = WEATHER_DESC[code] || '未知';
    if (heroCity) heroCity.textContent = cityName;
    if (heroWind) heroWind.textContent = weather.windspeed || '--';
    if (heroHumidity) heroHumidity.textContent = weather.humidity || '--';
    if (heroTime) heroTime.textContent = isNight ? '🌙 夜间' : '☀️ 白天';

    updateHealingText(weatherTheme || 'default');
}

async function initWeather() {
    if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const { latitude, longitude } = pos.coords;
                const [weather, city] = await Promise.all([
                    fetchWeather(latitude, longitude),
                    reverseGeocode(latitude, longitude),
                ]);
                if (weather) updateWeatherUI(weather, city);
            },
            async () => { await fallbackWeather(); },
            { timeout: 5000 }
        );
    } else { await fallbackWeather(); }
}

async function fallbackWeather() {
    // Try multiple IP geolocation services
    const ipServices = [
        async () => {
            const res = await fetch('https://api.ip.sb/geoip/');
            const d = await res.json();
            return { lat: d.latitude, lon: d.longitude, city: d.city };
        },
        async () => {
            const res = await fetch('https://ipapi.co/json/');
            const d = await res.json();
            return { lat: d.latitude, lon: d.longitude, city: d.city };
        },
    ];
    for (const svc of ipServices) {
        try {
            const { lat, lon, city } = await svc();
            if (lat) {
                const weather = await fetchWeather(lat, lon);
                if (weather) { updateWeatherUI(weather, city || await reverseGeocode(lat, lon)); return; }
            }
        } catch(e) {}
    }
    // Ultimate fallback: Beijing
    const weather = await fetchWeather(39.9042, 116.4074);
    if (weather) updateWeatherUI(weather, '北京');
}
initWeather();

/* ===== City Search ===== */
let citySearchTimer = null;

async function searchCities() {
    const input = document.getElementById('citySearchInput');
    const query = input.value.trim();
    if (query.length < 2) { document.getElementById('cityDropdown').innerHTML = ''; return; }
    clearTimeout(citySearchTimer);
    citySearchTimer = setTimeout(async () => {
        try {
            const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=zh&format=json`);
            const data = await res.json();
            const dropdown = document.getElementById('cityDropdown');
            if (!data.results || data.results.length === 0) {
                dropdown.innerHTML = '<div class="city-dropdown-item" style="color:var(--muted)">未找到城市</div>';
                return;
            }
            dropdown.innerHTML = data.results.map(r => {
                const admin = r.admin1 || '';
                const country = r.country || '';
                const label = [r.name, admin].filter(Boolean).join(', ');
                const safeName = r.name.replace(/'/g, "\\'");
                const safeAdmin = admin.replace(/'/g, "\\'");
                return `<div class="city-dropdown-item" onclick="selectCity(${r.latitude},${r.longitude},'${safeName}','${safeAdmin}')">${label}<span class="country">${country}</span></div>`;
            }).join('');
        } catch (err) { console.error('City search error:', err); }
    }, 300);
}

function handleCityKey(e) {
    if (e.key === 'Escape') closeCitySearch();
    else if (e.key === 'Enter') { e.preventDefault(); const first = document.querySelector('.city-dropdown-item'); if (first && first.onclick) first.click(); }
}

function toggleCitySearch() {
    const box = document.getElementById('citySearchBox');
    if (box.style.display !== 'none') { closeCitySearch(); return; }
    box.style.display = 'block';
    const input = document.getElementById('citySearchInput');
    input.value = '';
    input.focus();
    document.getElementById('cityDropdown').innerHTML = '';
}

function closeCitySearch() {
    document.getElementById('citySearchBox').style.display = 'none';
    document.getElementById('cityDropdown').innerHTML = '';
}

async function selectCity(lat, lon, cityName, region) {
    document.getElementById('citySearchBox').style.display = 'none';
    document.getElementById('cityDropdown').innerHTML = '';
    const heroCity = document.getElementById('weatherHeroCity');
    if (heroCity) heroCity.textContent = '加载中...';
    const weather = await fetchWeather(lat, lon);
    if (weather) updateWeatherUI(weather, region ? `${cityName}, ${region}` : cityName);
}

document.addEventListener('click', function(e) {
    const box = document.getElementById('citySearchBox');
    const btn = document.querySelector('.city-switch-btn');
    if (box && box.style.display !== 'none' && !box.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
        closeCitySearch();
    }
});

/* ===== Data Store ===== */
const STORAGE_KEY_SCHEDULE = 'app_schedule';
const STORAGE_KEY_TODOS = 'app_todos';

function getSchedule() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY_SCHEDULE)) || []; } catch { return []; } }
function setSchedule(d) { localStorage.setItem(STORAGE_KEY_SCHEDULE, JSON.stringify(d)); }
function getTodos() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY_TODOS)) || []; } catch { return []; } }
function setTodos(d) { localStorage.setItem(STORAGE_KEY_TODOS, JSON.stringify(d)); }

const TIME_SLOTS = [
    '第1-2节 08:00-09:35',
    '第3-4节 10:00-11:35',
    '第5-6节 14:00-15:35',
    '第7-8节 16:00-17:35',
    '第9-10节 19:00-20:35',
];

/* ===== Schedule — Gallery Render ===== */

const DAY_LABELS = ['周一','周二','周三','周四','周五','周六','周日'];
const DAY_SUBS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

function renderSchedule() {
    const courses = getSchedule();
    const gallery = document.getElementById('scheduleGallery');
    if (!gallery) return;

    const today = new Date().getDay(); // 0=Sun, 1=Mon...
    const todayIndex = today === 0 ? 7 : today;

    gallery.innerHTML = '';

    for (let day = 1; day <= 7; day++) {
        const dayCourses = courses.filter(c => String(c.day) === String(day));

        const column = document.createElement('div');
        column.className = 'schedule-day-column';
        if (day === todayIndex) column.classList.add('today');

        // Day header
        const header = document.createElement('div');
        header.className = 'schedule-day-header';
        header.innerHTML = `<div class="day-name">${DAY_LABELS[day-1]}</div><div class="day-sub">${DAY_SUBS[day-1]}</div>`;

        // Day body
        const body = document.createElement('div');
        body.className = 'schedule-day-body';

        if (dayCourses.length === 0) {
            body.innerHTML = '<div class="empty-day-body">·</div>';
        } else {
            dayCourses.forEach(course => {
                const card = document.createElement('div');
                card.className = 'course-card';
                card.addEventListener('click', () => editCourse(course));

                const timeDisplay = course.startTime || '';
                const teacherDisplay = course.teacher ? `👨‍🏫 ${course.teacher}` : '';
                const roomDisplay = course.room ? `📍 ${course.room}` : '';

                card.innerHTML = `
                    <div class="course-name">${escapeHtml(course.name)}</div>
                    ${timeDisplay ? `<div class="course-time-tag">${escapeHtml(timeDisplay)}</div>` : ''}
                    <div class="course-detail">
                        ${teacherDisplay ? `<div class="detail-row">${escapeHtml(teacherDisplay)}</div>` : ''}
                        ${roomDisplay ? `<div class="detail-row">${escapeHtml(roomDisplay)}</div>` : ''}
                    </div>
                    <span class="course-del" onclick="event.stopPropagation(); deleteCourse(${course.id})" title="删除">✕</span>
                `;
                body.appendChild(card);
            });
        }

        column.appendChild(header);
        column.appendChild(body);
        gallery.appendChild(column);
    }
}

function openScheduleModal(course) {
    document.getElementById('scheduleModalTitle').textContent = course ? '编辑课程' : '添加课程';
    document.getElementById('schedId').value = course ? course.id : '';
    document.getElementById('schedName').value = course ? course.name : '';
    document.getElementById('schedTeacher').value = course ? course.teacher : '';
    document.getElementById('schedRoom').value = course ? course.room : '';
    document.getElementById('schedDay').value = course ? course.day : '';
    document.getElementById('schedTime').value = course ? course.startTime : '';
    document.getElementById('schedNote').value = course ? course.note : '';
    document.getElementById('scheduleModal').style.display = 'flex';
}

function closeScheduleModal() { document.getElementById('scheduleModal').style.display = 'none'; }

function saveSchedule(e) {
    e.preventDefault();
    const id = document.getElementById('schedId').value;
    const course = {
        id: id ? parseInt(id) : Date.now(),
        name: document.getElementById('schedName').value.trim(),
        teacher: document.getElementById('schedTeacher').value.trim(),
        room: document.getElementById('schedRoom').value.trim(),
        day: document.getElementById('schedDay').value,
        startTime: document.getElementById('schedTime').value.trim(),
        endTime: '',
        note: document.getElementById('schedNote').value.trim(),
    };
    const courses = getSchedule();
    if (id) { const idx = courses.findIndex(c => c.id === parseInt(id)); if (idx !== -1) courses[idx] = course; }
    else { courses.push(course); }
    setSchedule(courses);
    renderSchedule();
    closeScheduleModal();
}

function editCourse(course) { openScheduleModal(course); }

function deleteCourse(id) {
    if (!confirm('确定删除此课程？')) return;
    setSchedule(getSchedule().filter(c => c.id !== id));
    renderSchedule();
}

function handleFileImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    const status = document.getElementById('importStatus');
    status.style.display = 'block'; status.className = 'status-msg'; status.textContent = '正在解析文件...';
    const fd = new FormData(); fd.append('file', file);
    fetch('/api/import', { method: 'POST', body: fd })
        .then(r => r.json())
        .then(data => {
            if (data.error) { status.className = 'status-msg error'; status.textContent = '❌ ' + data.error; }
            else {
                const courses = getSchedule();
                const existing = new Set(courses.map(c => `${c.name}-${c.day}`));
                let added = 0;
                data.courses.forEach(c => {
                    if (!existing.has(`${c.name}-${c.day}`)) { c.id = Date.now() + Math.random(); courses.push(c); existing.add(`${c.name}-${c.day}`); added++; }
                });
                setSchedule(courses); renderSchedule();
                status.className = 'status-msg success';
                status.textContent = `✅ 成功导入 ${added} 门课程（共 ${data.count} 条，跳过 ${data.count - added} 条重复）`;
            }
        })
        .catch(err => { status.className = 'status-msg error'; status.textContent = '❌ 导入失败: ' + err.message; });
    event.target.value = '';
}

function exportData() {
    const data = { schedule: getSchedule(), todos: getTodos(), exportTime: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'schedule-todo-backup.json'; a.click();
    URL.revokeObjectURL(url);
}

function handleBackupImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            if (data.schedule && confirm(`即将导入 ${data.schedule.length} 门课程和 ${data.todos ? data.todos.length : 0} 条待办，会覆盖现有数据，确定？`)) {
                setSchedule(data.schedule || []); if (data.todos) setTodos(data.todos);
                renderSchedule(); renderTodos(); alert('导入成功！');
            }
        } catch { alert('文件格式错误'); }
    };
    reader.readAsText(file);
    event.target.value = '';
}

/* ===== Todos ===== */
let todoFilter = 'all';

function renderTodos() {
    let todos = getTodos();
    const todayStr = new Date().toISOString().split('T')[0];
    if (todoFilter === 'active') todos = todos.filter(t => !t.done);
    else if (todoFilter === 'done') todos = todos.filter(t => t.done);
    else if (todoFilter === 'today') todos = todos.filter(t => t.dueDate === todayStr);

    const pOrder = { high: 0, medium: 1, low: 2 };
    todos.sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (pOrder[a.priority] !== pOrder[b.priority]) return pOrder[a.priority] - pOrder[b.priority];
        return (a.dueDate || '') < (b.dueDate || '') ? -1 : 1;
    });

    const total = getTodos().length;
    const active = getTodos().filter(t => !t.done).length;
    const todayCount = getTodos().filter(t => t.dueDate === todayStr && !t.done).length;
    document.getElementById('todoStats').innerHTML = `共 ${total} 项 | 进行中 ${active} | 今日 ${todayCount}`;

    const list = document.getElementById('todoList');
    if (todos.length === 0) {
        list.innerHTML = '<div class="empty-state"><span class="icon">🌿</span><p>暂无任务，享受片刻宁静</p></div>';
        return;
    }

    list.innerHTML = todos.map(t => `
        <div class="todo-item ${t.done ? 'done' : ''}">
            <div class="todo-check" onclick="toggleTodo(${t.id})" title="点击完成"></div>
            <div class="todo-body">
                <div class="todo-title">${escapeHtml(t.title)}</div>
                <div class="todo-meta">
                    ${t.dueDate ? `<span>📅 ${t.dueDate}</span>` : ''}
                    ${t.category ? `<span class="category-tag">${escapeHtml(t.category)}</span>` : ''}
                </div>
            </div>
            <span class="priority-badge priority-${t.priority}">${t.priority === 'high' ? '高' : t.priority === 'medium' ? '中' : '低'}</span>
            <div class="todo-actions">
                <button class="btn-edit" onclick="editTodo(${t.id})" title="编辑">✏️</button>
                <button class="btn-del" onclick="deleteTodo(${t.id})" title="删除">🗑️</button>
            </div>
        </div>
    `).join('');
}

function openTodoModal(todo) {
    document.getElementById('todoModalTitle').textContent = todo ? '编辑任务' : '添加任务';
    document.getElementById('todoId').value = todo ? todo.id : '';
    document.getElementById('todoTitle').value = todo ? todo.title : '';
    document.getElementById('todoDue').value = todo ? todo.dueDate : '';
    document.getElementById('todoPriority').value = todo ? todo.priority : 'medium';
    document.getElementById('todoCategory').value = todo ? todo.category : '';
    document.getElementById('todoModal').style.display = 'flex';
}

function closeTodoModal() { document.getElementById('todoModal').style.display = 'none'; }

function saveTodo(e) {
    e.preventDefault();
    const id = document.getElementById('todoId').value;
    const todos = getTodos();
    const existing = id ? todos.find(t => t.id === parseInt(id)) || {} : {};
    const todo = {
        id: id ? parseInt(id) : Date.now(),
        title: document.getElementById('todoTitle').value.trim(),
        dueDate: document.getElementById('todoDue').value,
        priority: document.getElementById('todoPriority').value,
        category: document.getElementById('todoCategory').value.trim(),
        done: existing.done || false,
        createdAt: existing.createdAt || new Date().toISOString(),
    };
    if (id) { const idx = todos.findIndex(t => t.id === parseInt(id)); if (idx !== -1) todos[idx] = todo; }
    else { todos.push(todo); }
    setTodos(todos);
    renderTodos();
    closeTodoModal();
}

function editTodo(id) { const t = getTodos().find(x => x.id === id); if (t) openTodoModal(t); }

function deleteTodo(id) {
    if (!confirm('确定删除此任务？')) return;
    setTodos(getTodos().filter(t => t.id !== id));
    renderTodos();
}

function toggleTodo(id) {
    const todos = getTodos();
    const idx = todos.findIndex(t => t.id === id);
    if (idx !== -1) { todos[idx].done = !todos[idx].done; setTodos(todos); renderTodos(); }
}

document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        todoFilter = btn.dataset.filter;
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderTodos();
    });
});

/* ===== Sound Toggle ===== */
function toggleAmbientSound() {
    const muted = AmbientSound.toggleMute();
    const btn = document.getElementById('soundToggleEdge');
    if (btn) { btn.textContent = muted ? '🔇' : '🔊'; btn.style.opacity = muted ? '0.5' : '1'; }
}

/* ===== Utils ===== */
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', function(e) { if (e.target === this) this.style.display = 'none'; });
});

/* ===== Alarm System ===== */
function getAlarms() { try { return JSON.parse(localStorage.getItem('app_alarms')) || []; } catch { return []; } }
function setAlarms(d) { localStorage.setItem('app_alarms', JSON.stringify(d)); }

function renderAlarms() {
    const list = document.getElementById('alarmList');
    if (!list) return;
    const alarms = getAlarms();
    if (alarms.length === 0) {
        list.innerHTML = '<div class="empty-state"><span class="icon">⏰</span><p>暂无提醒</p></div>';
        return;
    }
    alarms.sort((a, b) => a.time.localeCompare(b.time));
    list.innerHTML = alarms.map((a, i) => `
        <div class="alarm-item">
            <div class="alarm-info">
                <div class="alarm-time-display">${a.time}</div>
                ${a.label ? `<div class="alarm-label-display">${escapeHtml(a.label)}</div>` : ''}
            </div>
            <button class="alarm-del" onclick="deleteAlarm(${i})">🗑️</button>
        </div>
    `).join('');
}

function addAlarm() {
    const timeInput = document.getElementById('alarmTime');
    const labelInput = document.getElementById('alarmLabel');
    const time = timeInput.value;
    if (!time) return alert('请选择提醒时间');
    const alarms = getAlarms();
    alarms.push({ time, label: labelInput.value.trim(), id: Date.now() });
    setAlarms(alarms);
    renderAlarms();
    timeInput.value = '';
    labelInput.value = '';
    scheduleAlarmNotification(time, labelInput.value.trim());
}

function deleteAlarm(idx) {
    const alarms = getAlarms();
    alarms.splice(idx, 1);
    setAlarms(alarms);
    renderAlarms();
}

// Check alarms every 30s
function scheduleAlarmNotification(time, label) {
    const checkInterval = setInterval(() => {
        const now = new Date();
        const current = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
        if (current === time) {
            if (Notification.permission === 'granted') {
                new Notification('⏰ 提醒', { body: label || '时间到了！', icon: '/favicon.ico' });
            }
            clearInterval(checkInterval);
        }
    }, 30000);
}

// Request notification permission
if ('Notification' in window && Notification.permission === 'default') {
    setTimeout(() => Notification.requestPermission(), 3000);
}

/* ===== Background Image Upload ===== */
function handleBgImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        const dataUrl = e.target.result;
        localStorage.setItem('app_bg_image', dataUrl);
        applyCustomBackground(dataUrl);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
}

function applyCustomBackground(url) {
    document.querySelector('.forest-img').style.backgroundImage = `url('${url}')`;
    const coverBg = document.querySelector('.cover-bg');
    if (coverBg) coverBg.style.backgroundImage = `url('${url}')`;
}

function resetBgImage() {
    localStorage.removeItem('app_bg_image');
    const defaultBg = "url('/bg-new.png')";
    document.querySelector('.forest-img').style.backgroundImage = defaultBg;
    const coverBg = document.querySelector('.cover-bg');
    if (coverBg) coverBg.style.backgroundImage = defaultBg;
}

// Restore custom background on load
(function restoreBg() {
    const saved = localStorage.getItem('app_bg_image');
    if (saved) applyCustomBackground(saved);
})();

/* ===== Creative Section Transitions + Page Dots ===== */
(function initCreativeSections() {
    const sections = document.querySelectorAll('#section-weather, #section-workspace');
    const dots = document.querySelectorAll('.page-dot');
    if (!sections.length) return;

    // Click dot → scroll to section
    dots.forEach(dot => {
        dot.addEventListener('click', () => {
            const target = document.getElementById(dot.dataset.section);
            if (target) target.scrollIntoView({ behavior: 'smooth' });
        });
    });

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            const section = entry.target;
            if (entry.isIntersecting) {
                // Add creative entry animation
                section.classList.add('animate-in');
                // Update active dot
                dots.forEach(d => {
                    d.classList.toggle('active', d.dataset.section === section.id);
                });
            } else {
                // Remove animation so it can re-trigger
                section.classList.remove('animate-in');
            }
        });
    }, { threshold: 0.2, rootMargin: '0px 0px -60px 0px' });

    sections.forEach(section => observer.observe(section));

    // First section visible immediately
    if (sections[0]) sections[0].classList.add('animate-in');
})();

/* ===== Restore Mood on Load ===== */
(function restoreMood() {
    const saved = localStorage.getItem('app_mood');
    if (!saved) return;
    try {
        const m = JSON.parse(saved);
        const emojiEl = document.getElementById('moodEmoji');
        const labelEl = document.getElementById('moodLabel');
        const quoteEl = document.getElementById('moodQuote');
        if (emojiEl) emojiEl.textContent = m.emoji;
        if (labelEl) labelEl.textContent = m.label;
        if (quoteEl) quoteEl.textContent = MOOD_QUOTES[m.emoji] || '';
        document.querySelectorAll('.mood-dot').forEach(b => {
            b.classList.toggle('active', b.dataset.mood === m.emoji);
        });
    } catch(e) {}
})();

/* ===== Init ===== */
// Auto-restore courses if empty
(function autoRestore() {
    if (getSchedule().length === 0) {
        fetch('/api/import', {
            method: 'POST',
            body: (() => {
                const fd = new FormData();
                const blob = new Blob([
                    '课程名称,教师,教室,星期,节次\n' +
                    '计算机网络,贾铁军/张芊,计算中心206(软件),3,第1-2节\n' +
                    '操作系统,张娜娜,计算中心306(软件),1,第3-4节\n' +
                    '大学英语(4),周颖梅,一教202,2,第3-4节\n' +
                    '计算机网络,贾铁军/张芊,计算中心206(软件),3,第3-4节\n' +
                    '操作系统,张娜娜,计算中心306(软件),4,第3-4节\n'
                ], { type: 'text/csv' });
                fd.append('file', blob, 'schedule.csv');
                return fd;
            })(),
        })
        .then(r => r.json())
        .then(data => {
            if (data.courses) {
                data.courses.forEach(c => { c.id = Date.now() + Math.random(); });
                setSchedule(data.courses);
                renderSchedule();
            }
        })
        .catch(() => {});
    }
})();

renderSchedule();
renderTodos();
renderAlarms();
