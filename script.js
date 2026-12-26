const TEAM_STORAGE_KEY = "gp-wheel-of-fortune-teams";
const DEFAULT_TEAMS = ["Team 1", "Team 2"];
const TAU = 2 * Math.PI;
const friction = 0.991;
const rand = (min, max) => Math.random() * (max - min) + min;

const setupScreen = document.querySelector("#setup-screen");
const gameScreen = document.querySelector("#game-screen");
const teamList = document.querySelector("#team-list");
const teamRowTemplate = document.querySelector("#team-row-template");
const startButton = document.querySelector("#start-game");
const addTeamButton = document.querySelector("#add-team");
const editTeamsButton = document.querySelector("#edit-teams");
const currentTeamEl = document.querySelector("#current-team");
const scoreboard = document.querySelector("#scoreboard");
const wheelContainer = document.querySelector("#wheel-container");
const questionsContainer = document.querySelector("#questions-container");
const spinEl = document.querySelector("#spin");
const ctx = document.querySelector("#wheel").getContext("2d");
const rad = ctx.canvas.width / 2;

let categories = [];
let teams = [];
let currentTeamIndex = 0;
let angVel = 0;
let ang = 0;
let arc = 0;
let gameStarted = false;

function readSavedTeams() {
  try {
    const savedTeams = JSON.parse(localStorage.getItem(TEAM_STORAGE_KEY));
    return Array.isArray(savedTeams) && savedTeams.length
      ? savedTeams
          .filter((name) => typeof name === "string")
          .map((name) => name.trim())
          .filter(Boolean)
      : DEFAULT_TEAMS;
  } catch (error) {
    return DEFAULT_TEAMS;
  }
}

function saveTeamNames(names) {
  try {
    localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(names));
  } catch (error) {
    console.warn("Team names could not be saved in this browser.", error);
  }
}

function addTeamRow(name = "") {
  const row = teamRowTemplate.content.firstElementChild.cloneNode(true);
  const input = row.querySelector(".team-name-input");
  const removeButton = row.querySelector(".remove-team");
  input.value = name;
  input.addEventListener("input", updateSetupState);
  removeButton.addEventListener("click", () => {
    row.remove();
    updateSetupState();
  });
  teamList.appendChild(row);
  updateSetupState();
  if (!name) input.focus();
}

function updateSetupState() {
  const rows = [...teamList.querySelectorAll(".team-row")];
  rows.forEach((row) => {
    row.querySelector(".remove-team").disabled = rows.length <= 2;
  });
  const names = rows.map((row) => row.querySelector("input").value.trim());
  saveTeamNames(names.filter(Boolean));
  startButton.disabled =
    categories.length === 0 || names.length < 2 || names.some((name) => !name);
}

function getIndex() {
  if (!categories.length) return 0;
  return (
    Math.floor(categories.length - (ang / TAU) * categories.length) %
    categories.length
  );
}

function drawCategory(category, index) {
  const angleStart = arc * index;
  ctx.beginPath();
  ctx.fillStyle = category.color;
  ctx.moveTo(rad, rad);
  ctx.arc(rad, rad, rad, angleStart, angleStart + arc);
  ctx.lineTo(rad, rad);
  ctx.fill();

  ctx.save();
  ctx.translate(rad, rad);
  ctx.rotate(angleStart + arc / 2);
  ctx.textAlign = "right";
  ctx.fillStyle = "#fff";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(category.label, rad - 16, 6, rad * 0.72);
  ctx.restore();
}

function rotate() {
  if (!categories.length) return;
  const category = categories[getIndex()];
  ctx.canvas.style.transform = `rotate(${ang - Math.PI / 2}rad)`;
  spinEl.textContent = angVel ? category.label : "SPIN";
  spinEl.style.setProperty("--spin-color", category.color);
}

function frame() {
  if (!angVel) return;
  angVel *= friction;
  if (angVel < 0.002) {
    angVel = 0;
    rotate();
    displayQuestions();
    return;
  }
  ang = (ang + angVel) % TAU;
  rotate();
  requestAnimationFrame(frame);
}

function renderScoreboard() {
  scoreboard.replaceChildren();
  teams.forEach((team, index) => {
    const card = document.createElement("article");
    card.className = `score-card${index === currentTeamIndex ? " is-current" : ""}`;

    const info = document.createElement("div");
    info.className = "score-info";
    const name = document.createElement("strong");
    name.textContent = team.name;
    const points = document.createElement("span");
    points.className = "score-points";
    points.textContent = `${team.score} pts`;
    info.append(name, points);

    const controls = document.createElement("div");
    controls.className = "score-controls";
    [
      ["−", -1, `Remove one point from ${team.name}`],
      ["+", 1, `Add one point to ${team.name}`],
    ].forEach(([label, amount, description]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "score-button";
      button.textContent = label;
      button.setAttribute("aria-label", description);
      button.addEventListener("click", () => {
        team.score += amount;
        renderScoreboard();
      });
      controls.appendChild(button);
    });

    card.append(info, controls);
    scoreboard.appendChild(card);
  });
  const currentTeam = teams[currentTeamIndex];
  currentTeamEl.textContent = currentTeam ? currentTeam.name : "";
}

function returnToWheel() {
  questionsContainer.hidden = true;
  wheelContainer.hidden = false;
  spinEl.disabled = false;
}

function finishQuestion(category, question, questionCard) {
  category.remainingQuestions = category.remainingQuestions.filter(
    (item) => item !== question,
  );
  questionCard.remove();
  currentTeamIndex = (currentTeamIndex + 1) % teams.length;
  renderScoreboard();
  returnToWheel();
}

function displayQuestions() {
  const category = categories[getIndex()];
  questionsContainer.replaceChildren();
  wheelContainer.hidden = true;
  questionsContainer.hidden = false;

  const heading = document.createElement("div");
  heading.className = "section-heading question-heading";
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = `TURN: ${teams[currentTeamIndex].name}`;
  const title = document.createElement("h2");
  title.textContent = category.label;
  heading.append(eyebrow, title);
  questionsContainer.appendChild(heading);

  const instruction = document.createElement("p");
  instruction.className = "question-instruction";
  instruction.textContent =
    "Reveal a question, then click its text when finished to pass the turn.";
  questionsContainer.appendChild(instruction);

  if (!category.remainingQuestions.length) {
    const message = document.createElement("p");
    message.className = "empty-message";
    message.textContent =
      "There are no questions left in this category. Spin again.";
    questionsContainer.appendChild(message);
    const backButton = createBackButton();
    questionsContainer.appendChild(backButton);
    return;
  }

  category.remainingQuestions.forEach((question, index) => {
    const questionData = typeof question === "string" ? { question } : question;
    const questionCard = document.createElement("article");
    questionCard.className = "question-card";
    const placeholder = document.createElement("p");
    placeholder.className = "placeholder";
    placeholder.textContent = `Question ${index + 1}`;
    const revealButton = document.createElement("button");
    revealButton.type = "button";
    revealButton.className = "button button-secondary reveal-button";
    revealButton.textContent = "Reveal question";
    const questionText = document.createElement("button");
    questionText.type = "button";
    questionText.className = "question-text";
    questionText.textContent = questionData.question;
    questionText.hidden = true;

    const choices = Array.isArray(questionData.options)
      ? document.createElement("ol")
      : null;
    if (choices) {
      choices.className = "answer-options";
      questionData.options.slice(0, 4).forEach((option, optionIndex) => {
        const choice = document.createElement("li");
        choice.value = optionIndex + 1;
        choice.textContent = option;
        choices.appendChild(choice);
      });
      choices.hidden = true;
    }

    const answerButton = document.createElement("button");
    answerButton.type = "button";
    answerButton.className = "button button-answer";
    answerButton.textContent = "Reveal answer";
    answerButton.hidden = true;
    const answerText = document.createElement("p");
    answerText.className = "answer-text";
    answerText.textContent = questionData.answer || "No answer added yet.";
    answerText.hidden = true;

    revealButton.addEventListener("click", () => {
      questionsContainer.querySelectorAll(".question-card").forEach((card) => {
        const isSelected = card === questionCard;
        card.classList.toggle("is-muted", !isSelected);
        card.querySelector(".reveal-button").disabled = !isSelected;
        if (!isSelected) {
          card.querySelector(".question-text").hidden = true;
          const otherChoices = card.querySelector(".answer-options");
          if (otherChoices) otherChoices.hidden = true;
          card.querySelector(".button-answer").hidden = true;
          card.querySelector(".answer-text").hidden = true;
        }
      });
      questionText.hidden = false;
      if (choices) choices.hidden = false;
      answerButton.hidden = !questionData.answer;
      questionText.focus();
    });

    answerButton.addEventListener("click", () => {
      answerText.hidden = false;
      if (choices && Number.isInteger(questionData.correctOption)) {
        choices.querySelectorAll("li").forEach((choice, choiceIndex) => {
          choice.classList.toggle(
            "is-correct",
            questionData.correctOption === choiceIndex,
          );
        });
      }
      answerButton.disabled = true;
    });

    questionText.addEventListener("click", () =>
      finishQuestion(category, question, questionCard),
    );
    questionCard.append(placeholder, revealButton, questionText);
    if (choices) questionCard.appendChild(choices);
    questionCard.append(answerButton, answerText);
    questionsContainer.appendChild(questionCard);
  });

  questionsContainer.appendChild(createBackButton());
}

function createBackButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button button-secondary back-button";
  button.textContent = "Back to wheel";
  button.addEventListener("click", returnToWheel);
  return button;
}

function startGame() {
  const names = [...teamList.querySelectorAll(".team-name-input")].map(
    (input) => input.value.trim(),
  );
  if (names.length < 2 || names.some((name) => !name) || !categories.length)
    return;

  saveTeamNames(names);
  teams = names.map((name) => ({ name, score: 0 }));
  currentTeamIndex = 0;
  categories = categories.map((category) => ({
    ...category,
    remainingQuestions: [...category.questions],
  }));
  gameStarted = true;
  setupScreen.hidden = true;
  gameScreen.hidden = false;
  wheelContainer.hidden = false;
  questionsContainer.hidden = true;
  ang = 0;
  angVel = 0;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  categories.forEach(drawCategory);
  renderScoreboard();
  rotate();
}

function showSetup() {
  gameStarted = false;
  angVel = 0;
  gameScreen.hidden = true;
  setupScreen.hidden = false;
  const savedNames = teams.length
    ? teams.map((team) => team.name)
    : readSavedTeams();
  teamList.replaceChildren();
  savedNames.forEach((name) => addTeamRow(name));
  updateSetupState();
}

async function init() {
  readSavedTeams().forEach((name) => addTeamRow(name));
  addTeamButton.addEventListener("click", () => addTeamRow());
  startButton.addEventListener("click", startGame);
  editTeamsButton.addEventListener("click", showSetup);
  spinEl.addEventListener("click", () => {
    if (!gameStarted || angVel || questionsContainer.hidden === false) return;
    angVel = rand(0.25, 0.45);
    requestAnimationFrame(frame);
  });

  try {
    const response = await fetch("questions.json");
    if (!response.ok)
      throw new Error(`Failed to fetch questions: ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data) || !data.length)
      throw new Error("No question categories were found.");
    categories = data;
    arc = TAU / categories.length;
    startButton.disabled = false;
    updateSetupState();
  } catch (error) {
    const errorMessage = document.querySelector("#load-error");
    errorMessage.textContent =
      "Could not load questions. Open this page from the hosted site and try again.";
    errorMessage.hidden = false;
    console.error("Failed to load questions:", error);
  }
}

init();
