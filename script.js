// Global State
const state = {
    userData: {
        name: '',
        group: '',
        email: '',
        guardianEmail: ''
    },
    questions: {}, // { R: [...], I: [...] }
    capabilities: {},
    occupations: {},
    answers: {
        R: 0, I: 0, A: 0, S: 0, E: 0, C: 0
    },
    capScores: {
        R: 0, I: 0, A: 0, S: 0, E: 0, C: 0
    },
    currentQuestionIndex: 0,
    flatQuestions: [], // [{section: 'R', text: '...'}, ...]
    startTime: null
};

// Configuration

// AM
//const GAS_URL = 'https://script.google.com/macros/s/AKfycbwS6p9kVewmeClis3xLIz7AnzLhGJuqgyWPjvyRdUuFZiJ34UyC1H1UtDtn4ZtqSzvYIg/exec';

// PM
const GAS_URL = 'https://script.google.com/macros/s/AKfycbxHvlsMrB77KKTmAMt-nsYBGTprRZFC3swwOaT-XsxGmh6urBYgf6Xi7IYs6G0ds60nzA/exec';


// DOM Elements
const screens = {
    login: document.getElementById('screen-login'),
    questions: document.getElementById('screen-questions'),
    capabilities: document.getElementById('screen-capabilities'),
    results: document.getElementById('screen-results')
};

// Init
document.addEventListener('DOMContentLoaded', async () => {
    await loadData();
    setupEventListeners();
});

async function loadData() {
    try {
        const response = await fetch('./data.json');
        const data = await response.json();

        state.questions = data.questions;
        state.capabilities = data.capabilities;
        state.occupations = data.occupations;

        // Flatten questions for the wizard
        const sections = ['R', 'I', 'A', 'S', 'E', 'C'];
        sections.forEach(sec => {
            state.questions[sec].forEach(q => {
                state.flatQuestions.push({ section: sec, text: q });
            });
        });

        console.log(`Loaded ${state.flatQuestions.length} questions.`);
    } catch (error) {
        console.error('Error loading data:', error);
        alert('Error cargando los datos del test. Por favor recarga la página.');
    }
}

function setupEventListeners() {
    // Login Form
    document.getElementById('login-form').addEventListener('submit', (e) => {
        e.preventDefault();
        state.userData.name = document.getElementById('student-name').value;
        state.userData.group = document.getElementById('student-group').value;
        state.userData.email = document.getElementById('student-email').value;
        state.userData.guardianEmail = document.getElementById('guardian-email').value;

        if (state.userData.name && state.userData.group && state.userData.email && state.userData.guardianEmail) {
            startTest();
        }
    });

    // Option Buttons
    document.querySelectorAll('.option-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const val = btn.getAttribute('data-value');
            handleAnswer(val === 'yes');
        });
    });

    // Finish Test Button
    document.getElementById('finish-test-btn').addEventListener('click', calculateResults);
}

function switchScreen(screenName) {
    Object.values(screens).forEach(s => {
        s.classList.add('hidden');
        s.classList.remove('active');
    });
    screens[screenName].classList.remove('hidden');
    // Force reflow for animation
    void screens[screenName].offsetWidth;
    screens[screenName].classList.add('active');
}

function startTest() {
    state.startTime = new Date();
    state.currentQuestionIndex = 0;
    // Reset answers
    ['R', 'I', 'A', 'S', 'E', 'C'].forEach(k => state.answers[k] = 0);

    showNextQuestion();
    switchScreen('questions');
}

function showNextQuestion() {
    if (state.currentQuestionIndex >= state.flatQuestions.length) {
        showCapabilitiesScreen();
        return;
    }

    const q = state.flatQuestions[state.currentQuestionIndex];
    document.getElementById('question-text').innerText = q.text;

    // Update progress
    const progress = ((state.currentQuestionIndex) / state.flatQuestions.length) * 100;
    document.getElementById('progress-bar').style.width = `${progress}%`;
    document.getElementById('current-step').innerText = state.currentQuestionIndex + 1;
    document.getElementById('total-steps').innerText = state.flatQuestions.length;
}

function handleAnswer(isYes) {
    const q = state.flatQuestions[state.currentQuestionIndex];
    if (isYes) {
        state.answers[q.section]++;
    }

    state.currentQuestionIndex++;
    showNextQuestion();
}

function showCapabilitiesScreen() {
    const container = document.getElementById('capabilities-container');
    container.innerHTML = '';

    const sections = ['R', 'I', 'A', 'S', 'E', 'C'];

    sections.forEach(sec => {
        const desc = state.capabilities[sec];
        const div = document.createElement('div');
        div.className = 'capability-item';
        div.innerHTML = `
            <label>${sec} - ${desc}</label>
            <div class="rating-input">
                <input type="range" class="cap-range" data-section="${sec}" min="1" max="7" value="4" oninput="this.nextElementSibling.value = this.value">
                <output>4</output>
            </div>
        `;
        container.appendChild(div);
    });

    switchScreen('capabilities');
}

async function calculateResults() {
    // 1. Get Capability Scores
    document.querySelectorAll('.cap-range').forEach(input => {
        const sec = input.getAttribute('data-section');
        state.capScores[sec] = parseInt(input.value);
    });

    // 2. Calculate Total Scores
    const totalScores = {};
    ['R', 'I', 'A', 'S', 'E', 'C'].forEach(sec => {
        totalScores[sec] = state.answers[sec] + state.capScores[sec];
    });

    console.log('Scores:', totalScores);

    // 3. Determine Holland Code (Top 2)
    const sortedDetails = Object.entries(totalScores).sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1]; // Sort by score desc
        return Math.random() - 0.5; // Random tie breaker
    });

    const code = sortedDetails[0][0] + sortedDetails[1][0];

    // 4. Get Occupations
    // Check exact match first, then permutations if needed (e.g. RA vs AR).
    // The prompt implies mapping "the resulting code".
    // Usually EA is same as AE for job lists, but the CSV `OCUPACIONES` has specific codes.
    // I will look for exact match, and if not found, try the reverse.

    let jobs = state.occupations[code] || [];
    if (jobs.length === 0) {
        const reverseCode = code.split('').reverse().join('');
        jobs = state.occupations[reverseCode] || [];
    }

    // 5. Show Results
    document.getElementById('result-code').innerText = code;
    const jobsList = document.getElementById('careers-list');
    jobsList.innerHTML = '';

    if (jobs.length > 0) {
        jobs.forEach(job => {
            const li = document.createElement('li');
            li.innerText = job;
            jobsList.appendChild(li);
        });
    } else {
        jobsList.innerHTML = '<li>No se encontraron ocupaciones exactas para este código en la base de datos.</li>';
    }

    switchScreen('results');

    // 6. Send Email
    await sendEmail(code, jobs);
}

async function sendEmail(code, jobs) {
    const statusBox = document.getElementById('email-status');
    const loadingOverlay = document.getElementById('loading-overlay');

    if (GAS_URL === 'PASTE_YOUR_APPS_SCRIPT_URL_HERE' || !GAS_URL) {
        console.warn('GAS URL not configured');
        return;
    }

    loadingOverlay.classList.remove('hidden');

    try {
        const payload = {
            student: state.userData,
            hollandCode: code,
            jobs: jobs
        };

        await fetch(GAS_URL, {
            method: 'POST',
            mode: 'no-cors', // Important for GAS
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        // Since mode is no-cors, we can't really read the response, but we assume it worked.
        loadingOverlay.classList.add('hidden');
        statusBox.classList.remove('hidden');

    } catch (error) {
        console.error('Email send failed', error);
        loadingOverlay.classList.add('hidden');
        // statusBox.innerText = 'Error al enviar correo (ver consola).';
    }
}
