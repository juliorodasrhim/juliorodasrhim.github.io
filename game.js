"use strict";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const overlay = document.querySelector("#game-overlay");
const overlayTitle = document.querySelector("#overlay-title");
const overlayMessage = document.querySelector("#overlay-message");
const scoreValue = document.querySelector("#score-value");
const livesValue = document.querySelector("#lives-value");
const levelValue = document.querySelector("#level-value");
const modeValue = document.querySelector("#mode-value");
const statusLine = document.querySelector("#game-status");
const startButton = document.querySelector("#start-button");
const pauseButton = document.querySelector("#pause-button");
const restartButton = document.querySelector("#restart-button");
const trainButton = document.querySelector("#train-button");
const watchButton = document.querySelector("#watch-button");
const episodesValue = document.querySelector("#episodes-value");
const bestValue = document.querySelector("#best-value");
const rewardValue = document.querySelector("#reward-value");
const statesValue = document.querySelector("#states-value");
const evaluationScoreValue = document.querySelector("#evaluation-score-value");
const returnRateValue = document.querySelector("#return-rate-value");
const improvementValue = document.querySelector("#improvement-value");
const trainingProgress = document.querySelector("#training-progress");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const PADDLE_WIDTH = 126;
const PADDLE_HEIGHT = 14;
const PADDLE_Y = HEIGHT - 34;
const BALL_RADIUS = 8;
const BRICK_COLUMNS = 8;
const BRICK_ROWS = 5;
const BRICK_WIDTH = 96;
const BRICK_HEIGHT = 24;
const BRICK_GAP = 10;
const BRICK_LEFT = (WIDTH - (BRICK_COLUMNS * BRICK_WIDTH + (BRICK_COLUMNS - 1) * BRICK_GAP)) / 2;
const TRAINING_EPISODES = 120;
const TRAINING_FRAME_LIMIT = 6000;
const ACTIONS = [-1, 0, 1];
const BRICK_COLORS = ["#c6df83", "#90c479", "#60ad77", "#3b9468", "#27765a"];

const keys = new Set();
const qValues = new Map();
let bricks = [];
let score = 0;
let lives = 3;
let level = 1;
let paddleX = (WIDTH - PADDLE_WIDTH) / 2;
let ball = { x: WIDTH / 2, y: PADDLE_Y - BALL_RADIUS - 3, vx: 4, vy: -4.5 };
let gameState = "ready";
let aiPlaying = false;
let training = false;
let episodes = 0;
let bestTrainingScore = 0;
let recentRewards = [];
let epsilon = 0.3;
let baselineEvaluation = null;
let lastEvaluation = null;
let animationFrame = 0;
let lastFrame = 0;
let timeAccumulator = 0;

function makeBricks() {
	return Array.from({ length: BRICK_ROWS * BRICK_COLUMNS }, (_, index) => ({
		x: BRICK_LEFT + (index % BRICK_COLUMNS) * (BRICK_WIDTH + BRICK_GAP),
		y: 82 + Math.floor(index / BRICK_COLUMNS) * (BRICK_HEIGHT + BRICK_GAP),
		color: BRICK_COLORS[Math.floor(index / BRICK_COLUMNS)],
		alive: true
	}));
}

function resetBall() {
	ball = { x: WIDTH / 2, y: PADDLE_Y - BALL_RADIUS - 3, vx: 4 + Math.random() * 0.7, vy: -4.5 };
	paddleX = (WIDTH - PADDLE_WIDTH) / 2;
}

function updateStats() {
	scoreValue.textContent = String(score);
	livesValue.textContent = String(lives);
	levelValue.textContent = String(level);
	modeValue.textContent = aiPlaying ? "AI" : "Player";
	startButton.disabled = gameState === "playing";
	pauseButton.disabled = gameState !== "playing" && gameState !== "paused";
	pauseButton.textContent = gameState === "paused" ? "Resume" : "Pause";
	watchButton.textContent = aiPlaying && gameState !== "over" ? "Stop AI" : "Watch AI play";
}

function showOverlay(title, message) {
	overlayTitle.textContent = title;
	overlayMessage.textContent = message;
	overlay.hidden = false;
}

function hideOverlay() {
	overlay.hidden = true;
}

function startGame(useAI = aiPlaying) {
	aiPlaying = useAI;
	gameState = "playing";
	if (bricks.length === 0 || !bricks.some((brick) => brick.alive)) {
		bricks = makeBricks();
	}
	hideOverlay();
	statusLine.textContent = aiPlaying ? "AI is playing." : "Game in progress.";
	updateStats();
	lastFrame = 0;
	timeAccumulator = 0;
	if (!animationFrame) animationFrame = requestAnimationFrame(gameLoop);
}

function restartGame(useAI = false) {
	score = 0;
	lives = 3;
	level = 1;
	aiPlaying = useAI;
	bricks = makeBricks();
	resetBall();
	gameState = "ready";
	statusLine.textContent = useAI ? "AI ready. Start the game to watch." : "Ready when you are.";
	showOverlay("Ready to break out?", useAI ? "Press Start game to watch the trained agent." : "Start a game, or train the AI and watch it play.");
	updateStats();
	draw();
}

function togglePause() {
	if (gameState === "playing") {
		gameState = "paused";
		showOverlay("Game paused", "Press Space or Resume when you are ready.");
		statusLine.textContent = "Game paused.";
	} else if (gameState === "paused") {
		gameState = "playing";
		hideOverlay();
		statusLine.textContent = aiPlaying ? "AI is playing." : "Game in progress.";
		lastFrame = 0;
		timeAccumulator = 0;
		if (!animationFrame) animationFrame = requestAnimationFrame(gameLoop);
	}
	updateStats();
}

function clamp(value, minimum, maximum) {
	return Math.max(minimum, Math.min(maximum, value));
}

function draw() {
	context.clearRect(0, 0, WIDTH, HEIGHT);
	context.fillStyle = "#10251d";
	context.fillRect(0, 0, WIDTH, HEIGHT);
	context.strokeStyle = "rgb(215 236 210 / 7%)";
	context.lineWidth = 1;
	for (let x = 32; x < WIDTH; x += 32) {
		context.beginPath();
		context.moveTo(x, 0);
		context.lineTo(x, HEIGHT);
		context.stroke();
	}
	for (const brick of bricks) {
		if (!brick.alive) continue;
		context.fillStyle = brick.color;
		context.fillRect(brick.x, brick.y, BRICK_WIDTH, BRICK_HEIGHT);
		context.fillStyle = "rgb(255 255 255 / 20%)";
		context.fillRect(brick.x, brick.y, BRICK_WIDTH, 3);
	}
	context.fillStyle = "#d8e9a6";
	context.fillRect(paddleX, PADDLE_Y, PADDLE_WIDTH, PADDLE_HEIGHT);
	context.beginPath();
	context.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
	context.fillStyle = "#ffffff";
	context.shadowColor = "#d8e9a6";
	context.shadowBlur = 14;
	context.fill();
	context.shadowBlur = 0;
	context.fillStyle = "rgb(255 255 255 / 38%)";
	context.fillRect(0, HEIGHT - 1, WIDTH, 1);
}

function collideWithBricks() {
	for (const brick of bricks) {
		if (!brick.alive) continue;
		const nearestX = clamp(ball.x, brick.x, brick.x + BRICK_WIDTH);
		const nearestY = clamp(ball.y, brick.y, brick.y + BRICK_HEIGHT);
		const distanceX = ball.x - nearestX;
		const distanceY = ball.y - nearestY;
		if (distanceX * distanceX + distanceY * distanceY > BALL_RADIUS * BALL_RADIUS) continue;

		brick.alive = false;
		score += 10 * level;
		if (Math.abs(distanceX) > Math.abs(distanceY)) ball.vx *= -1;
		else ball.vy *= -1;
		return true;
	}
	return false;
}

function predictedLandingX(state) {
	if (state.vy <= 0) return state.ballX;
	const timeToPaddle = (PADDLE_Y - state.ballY) / state.vy;
	const rawX = state.ballX + state.vx * timeToPaddle;
	const span = WIDTH - 2 * BALL_RADIUS;
	const folded = ((rawX - BALL_RADIUS) % (2 * span) + 2 * span) % (2 * span);
	return BALL_RADIUS + (folded <= span ? folded : 2 * span - folded);
}

function stateKey(state) {
	const landingX = state.vy > 0 ? predictedLandingX(state) : state.ballX;
	const ballBin = Math.min(7, Math.floor(landingX / (WIDTH / 8)));
	const paddleBin = Math.min(7, Math.floor((state.paddleX + PADDLE_WIDTH / 2) / (WIDTH / 8)));
	const framesToPaddle = state.vy > 0 ? (PADDLE_Y - state.ballY) / state.vy : 90;
	const urgencyBin = Math.min(3, Math.max(0, Math.floor(framesToPaddle / 30)));
	const velocityBin = state.vx < -0.5 ? 0 : state.vx > 0.5 ? 2 : 1;
	const verticalBin = state.vy > 0 ? 1 : 0;
	return `${ballBin}:${paddleBin}:${urgencyBin}:${velocityBin}:${verticalBin}`;
}

function readState(game) {
	return { ballX: game.ball.x, ballY: game.ball.y, paddleX: game.paddleX, vx: game.ball.vx, vy: game.ball.vy };
}

function qValue(key, action) {
	return qValues.get(`${key}|${action}`) || 0;
}

function chooseAction(state, explore = false) {
	if (explore && Math.random() < epsilon) return ACTIONS[Math.floor(Math.random() * ACTIONS.length)];
	const key = stateKey(state);
	let bestValue = -Infinity;
	let bestActions = [];
	for (const action of ACTIONS) {
		const value = qValue(key, action);
		if (value > bestValue + 1e-9) {
			bestValue = value;
			bestActions = [action];
		} else if (Math.abs(value - bestValue) <= 1e-9) {
			bestActions.push(action);
		}
	}
	return bestActions.includes(0) ? 0 : bestActions[0];
}

function movePaddle(action, game) {
	game.paddleX = clamp(game.paddleX + action * 6.5, 0, WIDTH - PADDLE_WIDTH);
}

function moveBall(game, awardScore = false) {
	const previousY = game.ball.y;
	game.ball.x += game.ball.vx;
	game.ball.y += game.ball.vy;
	if (game.ball.x - BALL_RADIUS <= 0 || game.ball.x + BALL_RADIUS >= WIDTH) {
		game.ball.vx *= -1;
		game.ball.x = clamp(game.ball.x, BALL_RADIUS, WIDTH - BALL_RADIUS);
	}
	if (game.ball.y - BALL_RADIUS <= 0) {
		game.ball.vy = Math.abs(game.ball.vy);
		game.ball.y = BALL_RADIUS;
	}

	let brickHit = false;
	for (const brick of game.bricks) {
		if (!brick.alive) continue;
		if (game.ball.x + BALL_RADIUS < brick.x || game.ball.x - BALL_RADIUS > brick.x + BRICK_WIDTH ||
			game.ball.y + BALL_RADIUS < brick.y || game.ball.y - BALL_RADIUS > brick.y + BRICK_HEIGHT) continue;
		brick.alive = false;
		game.score += awardScore ? 10 : 1;
		game.ball.vy *= -1;
		brickHit = true;
		break;
	}

	let paddleHit = false;
	if (game.ball.vy > 0 && previousY + BALL_RADIUS <= PADDLE_Y && game.ball.y + BALL_RADIUS >= PADDLE_Y &&
		game.ball.x >= game.paddleX - BALL_RADIUS && game.ball.x <= game.paddleX + PADDLE_WIDTH + BALL_RADIUS) {
		const hitOffset = (game.ball.x - (game.paddleX + PADDLE_WIDTH / 2)) / (PADDLE_WIDTH / 2);
		game.ball.vx = hitOffset * 5.2;
		game.ball.vy = -Math.sqrt(Math.max(12, 45 - game.ball.vx * game.ball.vx));
		game.ball.y = PADDLE_Y - BALL_RADIUS;
		paddleHit = true;
	}
	return { brickHit, paddleHit, missed: game.ball.y - BALL_RADIUS > HEIGHT };
}

function gameLoop(timestamp) {
	if (gameState !== "playing") {
		animationFrame = 0;
		draw();
		return;
	}
	if (!lastFrame) lastFrame = timestamp;
	timeAccumulator += Math.min(timestamp - lastFrame, 50);
	lastFrame = timestamp;
	let steps = 0;
	while (timeAccumulator >= 1000 / 60 && steps < 3) {
		updateGame();
		timeAccumulator -= 1000 / 60;
		steps += 1;
	}
	draw();
	animationFrame = requestAnimationFrame(gameLoop);
}

function updateGame() {
	if (aiPlaying) {
		const paddle = { paddleX };
		const state = readState({ ball, paddleX });
		movePaddle(state.vy > 0 ? chooseAction(state) : 0, paddle);
		paddleX = paddle.paddleX;
	} else {
		if (keys.has("arrowleft") || keys.has("a")) paddleX -= 7;
		if (keys.has("arrowright") || keys.has("d")) paddleX += 7;
		paddleX = clamp(paddleX, 0, WIDTH - PADDLE_WIDTH);
	}
	const game = { ball, paddleX, bricks, score };
	const collision = moveBall(game, true);
	score = game.score;
	if (collision.brickHit) {
		const remaining = bricks.some((brick) => brick.alive);
		if (!remaining) {
			level += 1;
			bricks = makeBricks();
			resetBall();
			ball.vy = -4.5 - Math.min(level - 1, 5) * 0.35;
			statusLine.textContent = `Level ${level}: new bricks, faster ball.`;
		}
	}
	if (collision.missed) {
		lives -= 1;
		if (lives <= 0) {
			gameState = "over";
			statusLine.textContent = `Game over. Final score: ${score}.`;
			showOverlay("Game over", `Final score: ${score}. Restart for another round.`);
		} else {
			resetBall();
			statusLine.textContent = `${lives} ${lives === 1 ? "life" : "lives"} remaining.`;
		}
	}
	updateStats();
}

function createTrainingGame(initialVelocity = (Math.random() - 0.5) * 5.5) {
	return {
		ball: { x: WIDTH / 2, y: PADDLE_Y - BALL_RADIUS - 3, vx: initialVelocity, vy: -4.5 },
		paddleX: (WIDTH - PADDLE_WIDTH) / 2,
		bricks: makeBricks(),
		score: 0,
		lives: 1
	};
}

function runTrainingEpisode({ learn = true, initialVelocity } = {}) {
	const game = createTrainingGame(initialVelocity);
	let totalReward = 0;
	let paddleHits = 0;
	let misses = 0;
	for (let frame = 0; frame < TRAINING_FRAME_LIMIT && game.lives > 0 && game.bricks.some((brick) => brick.alive); frame += 1) {
		const currentState = readState(game);
		const currentKey = stateKey(currentState);
		const descending = currentState.vy > 0;
		const targetX = descending ? predictedLandingX(currentState) : null;
		const distanceBefore = targetX === null ? 0 : Math.abs(targetX - (game.paddleX + PADDLE_WIDTH / 2));
		const action = descending ? chooseAction(currentState, learn) : 0;
		movePaddle(action, game);
		const collision = moveBall(game, true);
		let reward = collision.brickHit ? 0.35 : 0;
		if (descending) reward -= 0.003;
		if (collision.paddleHit) {
			paddleHits += 1;
			reward += 8;
		}
		if (collision.missed) {
			game.lives = 0;
			misses += 1;
			reward -= 22;
		}
		const cleared = game.bricks.every((brick) => !brick.alive);
		if (cleared) reward += 20;

		const nextState = readState(game);
		if (descending && !collision.paddleHit && !collision.missed && nextState.vy > 0) {
			const distanceAfter = Math.abs(predictedLandingX(nextState) - (game.paddleX + PADDLE_WIDTH / 2));
			reward += clamp(distanceBefore - distanceAfter, -6.5, 6.5) * 0.08;
		}
		const finished = game.lives === 0 || cleared;
		if (learn && descending) {
			const nextKey = stateKey(nextState);
			const oldValue = qValue(currentKey, action);
			const nextValue = finished || nextState.vy <= 0 ? 0 : Math.max(...ACTIONS.map((nextAction) => qValue(nextKey, nextAction)));
			qValues.set(`${currentKey}|${action}`, oldValue + 0.2 * (reward + 0.95 * nextValue - oldValue));
		}
		totalReward += reward;
		if (finished) return { score: game.score, reward: totalReward, paddleHits, misses };
	}
	return { score: game.score, reward: totalReward, paddleHits, misses };
}

function evaluatePolicy() {
	const startingVelocities = [-4.5, -3.7, -2.9, -2.1, -1.3, -0.7, 0.7, 1.3, 2.1, 2.9, 3.7, 4.5];
	let totalScore = 0;
	let totalPaddleHits = 0;
	let totalMisses = 0;
	for (const initialVelocity of startingVelocities) {
		const result = runTrainingEpisode({ learn: false, initialVelocity });
		totalScore += result.score;
		totalPaddleHits += result.paddleHits;
		totalMisses += result.misses;
	}
	const opportunities = totalPaddleHits + totalMisses;
	return {
		averageScore: totalScore / startingVelocities.length,
		returnRate: opportunities ? totalPaddleHits / opportunities * 100 : 0
	};
}

function updateTrainingStats() {
	episodesValue.textContent = `${episodes} / ${TRAINING_EPISODES}`;
	bestValue.textContent = String(bestTrainingScore);
	const average = recentRewards.length ? recentRewards.reduce((sum, reward) => sum + reward, 0) / recentRewards.length : 0;
	rewardValue.textContent = average.toFixed(1);
	statesValue.textContent = String(new Set(Array.from(qValues.keys(), (key) => key.split("|")[0])).size);
	evaluationScoreValue.textContent = lastEvaluation ? lastEvaluation.averageScore.toFixed(1) : "—";
	returnRateValue.textContent = lastEvaluation ? `${lastEvaluation.returnRate.toFixed(0)}%` : "—";
	if (baselineEvaluation && lastEvaluation) {
		const difference = lastEvaluation.averageScore - baselineEvaluation.averageScore;
		improvementValue.textContent = `${difference > 0 ? "+" : ""}${difference.toFixed(1)}`;
	} else {
		improvementValue.textContent = "—";
	}
	trainingProgress.value = episodes;
}

function trainBatch() {
	if (!training) return;
	for (let count = 0; count < 4 && episodes < TRAINING_EPISODES; count += 1) {
		const result = runTrainingEpisode();
		episodes += 1;
		bestTrainingScore = Math.max(bestTrainingScore, result.score);
		recentRewards.push(result.reward);
		if (recentRewards.length > 20) recentRewards.shift();
		epsilon = Math.max(0.04, epsilon * 0.985);
	}
	updateTrainingStats();
	statusLine.textContent = `Training AI: ${episodes} of ${TRAINING_EPISODES} episodes complete.`;
	if (episodes >= TRAINING_EPISODES) {
		training = false;
		lastEvaluation = evaluatePolicy();
		updateTrainingStats();
		trainButton.disabled = false;
		trainButton.textContent = "Train again";
		statusLine.textContent = `Training complete. Test average: ${evaluationScoreValue.textContent}; paddle return rate: ${returnRateValue.textContent}.`;
		return;
	}
	requestAnimationFrame(trainBatch);
}

startButton.addEventListener("click", () => startGame(aiPlaying));
pauseButton.addEventListener("click", togglePause);
restartButton.addEventListener("click", () => restartGame(false));
trainButton.addEventListener("click", () => {
	if (training) return;
	if (episodes >= TRAINING_EPISODES) {
		episodes = 0;
		bestTrainingScore = 0;
		recentRewards = [];
		epsilon = 0.3;
	}
	baselineEvaluation = evaluatePolicy();
	lastEvaluation = baselineEvaluation;
	updateTrainingStats();
	training = true;
	trainButton.disabled = true;
	trainButton.textContent = "Training...";
	statusLine.textContent = "Training AI with simulated games...";
	requestAnimationFrame(trainBatch);
});
watchButton.addEventListener("click", () => {
	if (aiPlaying && (gameState === "playing" || gameState === "paused")) {
		restartGame(false);
		return;
	}
	restartGame(true);
	startGame(true);
});

window.addEventListener("keydown", (event) => {
	const key = event.key.toLowerCase();
	if (["arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
	if (key === " " && !event.repeat) {
		if (gameState === "ready") startGame(aiPlaying);
		else togglePause();
	}
	if (key === "r" && !event.repeat) restartGame(false);
	keys.add(key);
});

window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());

bricks = makeBricks();
updateStats();
updateTrainingStats();
draw();