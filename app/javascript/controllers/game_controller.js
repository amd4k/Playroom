import { Controller } from "@hotwired/stimulus"

const winningLines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
]
const snakeGrid = 15
const snakeDirections = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
}

export default class extends Controller {
  static targets = ["cell", "status", "indicator", "round", "scoreX", "scoreO", "scoreCardX", "scoreCardO", "themeButton", "snakeCanvas", "snakeScore", "snakeBest", "snakeStatus", "snakeStatusIcon", "snakeStartLabel", "snakeMusicButton", "snakeEffectsButton", "memoryCard", "memoryPairs", "memoryMoves", "memoryTime", "memoryStatus", "memoryStatusIcon", "memoryMusicButton", "memoryEffectsButton"]

  connect() {
    this.scores = { X: 0, O: 0 }
    this.roundNumber = 1
    this.initializeTheme()
    this.resetBoard()
    this.renderTurn()
    this.initializeSnake()
    this.initializeMemory()
    this.onSnakeKeyDown = this.handleSnakeKeyDown.bind(this)
    window.addEventListener("keydown", this.onSnakeKeyDown)
    let savedGame
    try { savedGame = localStorage.getItem("playroom-game") } catch (_) { /* Default to Tic Tac Toe when storage is unavailable. */ }
    const savedChoice = document.querySelector(`[data-game-choice="${savedGame}"]`)
    if (savedChoice) this.selectGame({ currentTarget: savedChoice })
  }

  disconnect() {
    window.removeEventListener("keydown", this.onSnakeKeyDown)
    this.stopSnakeTimer()
    this.stopSnakeMusic()
    this.stopMemoryClock()
    this.stopMemoryMusic()
    this.stopMemoryOscillators("effects")
    if (this.memoryRevealTimer) window.clearTimeout(this.memoryRevealTimer)
  }

  play(event) {
    const cell = event.currentTarget
    const index = Number(cell.dataset.index)
    if (this.finished || this.board[index]) return

    this.board[index] = this.turn
    cell.textContent = this.turn === "X" ? "×" : "○"
    cell.classList.add(`mark-${this.turn.toLowerCase()}`, "is-filled")
    cell.setAttribute("aria-label", `Row ${Math.floor(index / 3) + 1}, column ${index % 3 + 1}, ${this.turn}`)
    this.playMoveSound(this.turn)

    const winningLine = winningLines.find(line => line.every(position => this.board[position] === this.turn))
    if (winningLine) {
      this.finished = true
      this.scores[this.turn]++
      this.scoreXTarget.textContent = this.scores.X
      this.scoreOTarget.textContent = this.scores.O
      winningLine.forEach(position => this.cellTargets[position].classList.add("is-winner"))
      this.statusTarget.textContent = `Player ${this.turn} wins!`
      this.indicatorTarget.textContent = "✦"
      this.indicatorTarget.className = "turn-indicator turn-winner"
      this.playWinSound()
      return
    }

    if (this.board.every(Boolean)) {
      this.finished = true
      this.statusTarget.textContent = "It’s a draw!"
      this.indicatorTarget.textContent = "↔"
      this.indicatorTarget.className = "turn-indicator turn-draw"
      return
    }

    this.turn = this.turn === "X" ? "O" : "X"
    this.renderTurn()
  }

  selectGame(event) {
    const selected = event.currentTarget.dataset.gameChoice
    if (selected !== "snake") {
      if (this.snakeState === "running") this.pauseSnake()
      this.stopSnakeMusic()
    }
    if (selected !== "memory-match") this.stopMemoryMusic()
    document.querySelectorAll("[data-game-panel]").forEach(panel => {
      panel.hidden = panel.dataset.gamePanel !== selected
    })
    document.querySelectorAll("[data-game-choice]").forEach(button => {
      const active = button.dataset.gameChoice === selected
      button.classList.toggle("is-selected", active)
      button.setAttribute("aria-pressed", String(active))
    })
    if (selected === "memory-match" && this.memoryStarted && !this.memoryFinished) this.startMemoryMusic()
    try { localStorage.setItem("playroom-game", selected) } catch (_) { /* Selection still works for this page. */ }
  }

  initializeMemory() {
    this.memoryMusicEnabled = true
    this.memoryEffectsEnabled = true
    this.renderMemoryAudioButtons()
    this.newMemoryGame()
  }

  newMemoryGame() {
    this.stopMemoryMusic()
    this.stopMemoryClock()
    if (this.memoryRevealTimer) window.clearTimeout(this.memoryRevealTimer)
    this.memoryRevealTimer = null
    const symbols = ["★", "☾", "♫", "♥", "⚡", "☀", "◆", "✿"]
    this.memoryDeck = [...symbols, ...symbols]
    for (let index = this.memoryDeck.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1))
      ;[this.memoryDeck[index], this.memoryDeck[swapIndex]] = [this.memoryDeck[swapIndex], this.memoryDeck[index]]
    }
    this.memoryFaceUp = []
    this.memoryMatched = new Set()
    this.memoryMovesCount = 0
    this.memoryPairCount = 0
    this.memoryElapsedSeconds = 0
    this.memoryLocked = false
    this.memoryFinished = false
    this.memoryStarted = false
    this.memoryMovesTarget.textContent = "0"
    this.memoryPairsTarget.textContent = "0"
    this.memoryTimeTarget.textContent = "00:00"
    this.setMemoryStatus("Find the matching pairs", "?", "READY?")
    this.memoryCardTargets.forEach((card, index) => {
      card.textContent = "?"
      card.className = "memory-card"
      card.disabled = false
      card.setAttribute("aria-label", `Card ${index + 1}, face down`)
      card.dataset.symbol = this.memoryDeck[index]
    })
  }

  flipMemoryCard(event) {
    const card = event.currentTarget
    const index = Number(card.dataset.index)
    if (this.memoryLocked || this.memoryFinished || this.memoryMatched.has(index) || this.memoryFaceUp.includes(index)) return

    if (!this.memoryStarted) {
      this.memoryStarted = true
      this.memoryClock = window.setInterval(() => {
        this.memoryElapsedSeconds++
        this.memoryTimeTarget.textContent = this.formatMemoryTime(this.memoryElapsedSeconds)
      }, 1000)
      this.setMemoryStatus("Find its matching symbol", "✦", "YOUR TURN")
      this.startMemoryMusic()
    }

    this.playMemoryEffect("flip")
    this.revealMemoryCard(index)
    this.memoryFaceUp.push(index)
    if (this.memoryFaceUp.length < 2) return

    this.memoryMovesCount++
    this.memoryMovesTarget.textContent = this.memoryMovesCount
    const [first, second] = this.memoryFaceUp
    if (this.memoryDeck[first] === this.memoryDeck[second]) {
      this.memoryMatched.add(first)
      this.memoryMatched.add(second)
      this.memoryCardTargets[first].classList.add("is-matched")
      this.memoryCardTargets[second].classList.add("is-matched")
      this.memoryCardTargets[first].disabled = true
      this.memoryCardTargets[second].disabled = true
      this.memoryPairCount++
      this.memoryPairsTarget.textContent = this.memoryPairCount
      this.memoryFaceUp = []
      if (this.memoryPairCount === 8) {
        this.memoryFinished = true
        this.stopMemoryClock()
        this.setMemoryStatus(`Solved in ${this.memoryMovesCount} moves!`, "✦", "ALL CLEAR")
        this.stopMemoryMusic()
        this.playMemoryEffect("win")
      } else {
        this.setMemoryStatus("Nice match! Find another", "✓", "PAIR FOUND")
        this.playMemoryEffect("match")
      }
      return
    }

    this.memoryLocked = true
    this.setMemoryStatus("No match. Try to remember", "↔", "NOT A MATCH")
    this.playMemoryEffect("miss")
    this.memoryRevealTimer = window.setTimeout(() => {
      this.concealMemoryCard(first)
      this.concealMemoryCard(second)
      this.memoryFaceUp = []
      this.memoryLocked = false
      this.memoryRevealTimer = null
      this.setMemoryStatus("Find the matching pairs", "?", "YOUR TURN")
    }, 800)
  }

  revealMemoryCard(index) {
    const card = this.memoryCardTargets[index]
    card.textContent = this.memoryDeck[index]
    card.classList.add("is-face-up", `symbol-${index % 6}`)
    card.setAttribute("aria-label", `Card ${index + 1}, ${this.memoryDeck[index]}`)
  }

  concealMemoryCard(index) {
    const card = this.memoryCardTargets[index]
    card.textContent = "?"
    card.className = "memory-card"
    card.setAttribute("aria-label", `Card ${index + 1}, face down`)
  }

  setMemoryStatus(message, icon, caption) {
    this.memoryStatusTarget.textContent = message
    this.memoryStatusIconTarget.textContent = icon
    this.memoryStatusIconTarget.className = `turn-indicator ${caption === "ALL CLEAR" ? "turn-winner" : "turn-x"}`
    this.memoryPanel.querySelector(".memory-message .turn-caption").textContent = caption
  }

  formatMemoryTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
  }

  stopMemoryClock() {
    if (this.memoryClock) window.clearInterval(this.memoryClock)
    this.memoryClock = null
  }

  toggleMemoryMusic() {
    this.memoryMusicEnabled = !this.memoryMusicEnabled
    this.renderMemoryAudioButtons()
    this.setMemoryGain("music", this.memoryMusicEnabled ? 0.22 : 0)
    if (this.memoryMusicEnabled && this.memoryStarted && !this.memoryFinished) this.startMemoryMusic()
    if (!this.memoryMusicEnabled) this.stopMemoryMusic()
  }

  toggleMemoryEffects() {
    this.memoryEffectsEnabled = !this.memoryEffectsEnabled
    this.renderMemoryAudioButtons()
    this.setMemoryGain("effects", this.memoryEffectsEnabled ? 0.7 : 0)
  }

  renderMemoryAudioButtons() {
    if (this.hasMemoryMusicButtonTarget) {
      this.memoryMusicButtonTarget.setAttribute("aria-pressed", String(this.memoryMusicEnabled))
      this.memoryMusicButtonTarget.innerHTML = `<span aria-hidden="true">♫</span> Music: ${this.memoryMusicEnabled ? "On" : "Off"}`
    }
    if (this.hasMemoryEffectsButtonTarget) {
      this.memoryEffectsButtonTarget.setAttribute("aria-pressed", String(this.memoryEffectsEnabled))
      this.memoryEffectsButtonTarget.innerHTML = `<span aria-hidden="true">♪</span> Effects: ${this.memoryEffectsEnabled ? "On" : "Off"}`
    }
  }

  setMemoryGain(track, value) {
    const audio = this.ensureMemoryAudio()
    const gain = track === "music" ? this.memoryMusicGain : this.memoryEffectsGain
    if (!audio || !gain) return
    gain.gain.cancelScheduledValues(audio.currentTime)
    gain.gain.setTargetAtTime(value, audio.currentTime, 0.025)
  }

  ensureMemoryAudio() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return null
      if (!this.memoryAudioContext || this.memoryAudioContext.state === "closed") {
        this.memoryAudioContext = new AudioContextClass()
        this.memoryMusicGain = this.memoryAudioContext.createGain()
        this.memoryMusicGain.gain.value = this.memoryMusicEnabled ? 0.22 : 0
        this.memoryMusicGain.connect(this.memoryAudioContext.destination)
        this.memoryEffectsGain = this.memoryAudioContext.createGain()
        this.memoryEffectsGain.gain.value = this.memoryEffectsEnabled ? 0.7 : 0
        this.memoryEffectsGain.connect(this.memoryAudioContext.destination)
      }
      if (this.memoryAudioContext.state === "suspended") this.memoryAudioContext.resume().catch(() => {})
      return this.memoryAudioContext
    } catch (_) {
      return null
    }
  }

  startMemoryMusic() {
    if (!this.memoryMusicEnabled || this.memoryMusicTimer) return
    const audio = this.ensureMemoryAudio()
    if (!audio) return
    // A gentle, 10-second chiptune phrase with a warm bass line and short rests.
    const melody = [
      659.25, 783.99, 880, 783.99, 659.25, 587.33, 523.25, null,
      587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 587.33, null,
      523.25, 659.25, 783.99, 880, 783.99, 659.25, 587.33, null,
      523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 523.25, null
    ]
    const bass = [130.81, 110, 87.31, 98]
    const beat = 0.32
    const startAt = audio.currentTime + 0.04
    melody.forEach((frequency, index) => {
      if (!frequency) return
      const at = startAt + index * beat
      this.playMemoryTone(frequency, at, beat * 0.68, "triangle", 0.12, "music")
      if (index % 8 === 0) this.playMemoryTone(bass[Math.floor(index / 8)], at, beat * 3.5, "sine", 0.22, "music")
    })
    this.memoryMusicTimer = window.setTimeout(() => {
      this.memoryMusicTimer = null
      this.startMemoryMusic()
    }, melody.length * beat * 1000 - 20)
  }

  stopMemoryMusic() {
    if (this.memoryMusicTimer) window.clearTimeout(this.memoryMusicTimer)
    this.memoryMusicTimer = null
    this.stopMemoryOscillators("music")
  }

  stopMemoryOscillators(track) {
    const oscillators = this.memoryOscillators?.[track]
    if (!oscillators) return
    oscillators.forEach(oscillator => {
      try { oscillator.stop() } catch (_) { /* It may have ended already. */ }
    })
    oscillators.clear()
  }

  playMemoryEffect(kind) {
    if (!this.memoryEffectsEnabled) return
    const audio = this.ensureMemoryAudio()
    if (!audio) return
    const at = audio.currentTime + 0.01
    if (kind === "flip") {
      this.playMemoryTone(740, at, 0.07, "square", 0.12, "effects")
    } else if (kind === "match") {
      this.playMemoryTone(659.25, at, 0.12, "square", 0.18, "effects")
      this.playMemoryTone(783.99, at + 0.09, 0.13, "square", 0.18, "effects")
      this.playMemoryTone(987.77, at + 0.18, 0.18, "square", 0.16, "effects")
    } else if (kind === "miss") {
      this.playMemoryTone(440, at, 0.11, "triangle", 0.16, "effects")
      this.playMemoryTone(349.23, at + 0.11, 0.15, "triangle", 0.14, "effects")
    } else if (kind === "win") {
      [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
        this.playMemoryTone(frequency, at + index * 0.12, 0.2, "square", 0.2, "effects")
      })
    }
  }

  playMemoryTone(frequency, at, duration, wave, volume, track) {
    const audio = this.memoryAudioContext
    const destination = track === "music" ? this.memoryMusicGain : this.memoryEffectsGain
    if (!audio || !destination) return
    const oscillator = audio.createOscillator()
    const envelope = audio.createGain()
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(frequency, at)
    envelope.gain.setValueAtTime(0.0001, at)
    envelope.gain.linearRampToValueAtTime(volume, at + 0.01)
    envelope.gain.setValueAtTime(volume, at + duration * 0.65)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    oscillator.connect(envelope)
    envelope.connect(destination)
    if (!this.memoryOscillators) this.memoryOscillators = { music: new Set(), effects: new Set() }
    this.memoryOscillators[track].add(oscillator)
    oscillator.onended = () => { this.memoryOscillators[track].delete(oscillator); oscillator.disconnect(); envelope.disconnect() }
    oscillator.start(at)
    oscillator.stop(at + duration + 0.005)
  }

  get memoryPanel() {
    return document.querySelector('[data-game-panel="memory-match"]')
  }

  initializeSnake() {
    this.snakeContext = this.snakeCanvasTarget.getContext("2d")
    this.snakeBestScore = this.readSnakeBestScore()
    this.snakeMusicEnabled = true
    this.snakeEffectsEnabled = true
    this.snakeBestTarget.textContent = this.snakeBestScore
    this.renderSnakeAudioButtons()
    this.resetSnake()
    this.drawSnake()
  }

  snakeStart() {
    if (this.snakeState === "running") {
      this.pauseSnake()
      return
    }
    if (this.snakeState === "over") this.resetSnake()
    this.snakeState = "running"
    this.setSnakeStatus("You’re on a roll", "▶", "IN THE GARDEN")
    this.snakeStartLabelTarget.textContent = "Pause game"
    this.startSnakeMusic()
    this.scheduleSnakeTick()
    this.drawSnake()
  }

  toggleSnakeMusic() {
    this.snakeMusicEnabled = !this.snakeMusicEnabled
    this.renderSnakeAudioButtons()
    this.setSnakeGain("music", this.snakeMusicEnabled ? 0.15 : 0)
    if (this.snakeMusicEnabled && (this.snakeState === "running" || this.snakeState === "paused")) this.startSnakeMusic()
    if (!this.snakeMusicEnabled) this.stopSnakeMusic()
  }

  toggleSnakeEffects() {
    this.snakeEffectsEnabled = !this.snakeEffectsEnabled
    this.renderSnakeAudioButtons()
    this.setSnakeGain("effects", this.snakeEffectsEnabled ? 0.7 : 0)
  }

  renderSnakeAudioButtons() {
    if (this.hasSnakeMusicButtonTarget) {
      this.snakeMusicButtonTarget.setAttribute("aria-pressed", String(this.snakeMusicEnabled))
      this.snakeMusicButtonTarget.innerHTML = `<span aria-hidden="true">♫</span> Music: ${this.snakeMusicEnabled ? "On" : "Off"}`
    }
    if (this.hasSnakeEffectsButtonTarget) {
      this.snakeEffectsButtonTarget.setAttribute("aria-pressed", String(this.snakeEffectsEnabled))
      this.snakeEffectsButtonTarget.innerHTML = `<span aria-hidden="true">♪</span> Effects: ${this.snakeEffectsEnabled ? "On" : "Off"}`
    }
  }

  setSnakeGain(track, value) {
    const audio = this.ensureSnakeAudio()
    const gain = track === "music" ? this.snakeMusicGain : this.snakeEffectsGain
    if (!audio || !gain) return
    gain.gain.cancelScheduledValues(audio.currentTime)
    gain.gain.setTargetAtTime(value, audio.currentTime, 0.025)
  }

  pauseSnake() {
    this.snakeState = "paused"
    this.stopSnakeTimer()
    this.setSnakeStatus("Paused", "Ⅱ", "PAUSED")
    this.snakeStartLabelTarget.textContent = "Resume game"
    this.drawSnake()
  }

  snakeTurn(event) {
    this.changeSnakeDirection(event.currentTarget.dataset.direction)
  }

  handleSnakeKeyDown(event) {
    const directions = {
      ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right"
    }
    if (directions[event.key] && !this.snakePanel.hidden) {
      event.preventDefault()
      if (this.snakeState !== "running" && this.snakeState !== "paused") this.snakeStart()
      this.changeSnakeDirection(directions[event.key])
    } else if (event.code === "Space" && !this.snakePanel.hidden) {
      event.preventDefault()
      this.snakeStart()
    }
  }

  changeSnakeDirection(name) {
    const next = snakeDirections[name]
    if (!next || (next.x === -this.snakeDirection.x && next.y === -this.snakeDirection.y)) return
    this.snakeNextDirection = next
  }

  resetSnake() {
    this.stopSnakeTimer()
    this.snakeState = "ready"
    this.snakeDirection = snakeDirections.right
    this.snakeNextDirection = this.snakeDirection
    this.snakeBody = [{ x: 6, y: 7 }, { x: 5, y: 7 }, { x: 4, y: 7 }]
    this.snakeFood = { x: 10, y: 7 }
    this.snakePoints = 0
    this.snakeScoreTarget.textContent = "0"
    this.snakeStartLabelTarget.textContent = "Start game"
    this.setSnakeStatus("Press start to play", "▶", "READY?")
  }

  tickSnake() {
    this.snakeDirection = this.snakeNextDirection
    const head = this.snakeBody[0]
    const next = { x: head.x + this.snakeDirection.x, y: head.y + this.snakeDirection.y }
    const eating = next.x === this.snakeFood.x && next.y === this.snakeFood.y
    const collisionBody = eating ? this.snakeBody : this.snakeBody.slice(0, -1)
    if (next.x < 0 || next.y < 0 || next.x >= snakeGrid || next.y >= snakeGrid || collisionBody.some(part => part.x === next.x && part.y === next.y)) {
      this.endSnakeGame()
      return
    }
    this.snakeBody.unshift(next)
    if (eating) {
      this.snakePoints += 10
      this.snakeScoreTarget.textContent = this.snakePoints
      this.playSnakeEatSound()
      if (this.snakePoints > this.snakeBestScore) {
        this.snakeBestScore = this.snakePoints
        this.snakeBestTarget.textContent = this.snakeBestScore
        try { localStorage.setItem("playroom-snake-best", String(this.snakeBestScore)) } catch (_) { /* Score remains available for this page. */ }
      }
      this.placeSnakeFood()
    } else {
      this.snakeBody.pop()
    }
    this.drawSnake()
    this.scheduleSnakeTick()
  }

  endSnakeGame() {
    this.snakeState = "over"
    this.stopSnakeTimer()
    this.stopSnakeMusic()
    this.playSnakeCrashSound()
    this.setSnakeStatus("The garden got you!", "×", "GAME OVER")
    this.snakeStartLabelTarget.textContent = "Play again"
    this.drawSnake()
  }

  ensureSnakeAudio() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return null
      if (!this.snakeAudioContext || this.snakeAudioContext.state === "closed") {
        this.snakeAudioContext = new AudioContextClass()
        this.snakeMusicGain = this.snakeAudioContext.createGain()
        this.snakeMusicGain.gain.value = this.snakeMusicEnabled ? 0.15 : 0
        this.snakeMusicGain.connect(this.snakeAudioContext.destination)
        this.snakeEffectsGain = this.snakeAudioContext.createGain()
        this.snakeEffectsGain.gain.value = this.snakeEffectsEnabled ? 0.7 : 0
        this.snakeEffectsGain.connect(this.snakeAudioContext.destination)
      }
      if (this.snakeAudioContext.state === "suspended") this.snakeAudioContext.resume().catch(() => {})
      return this.snakeAudioContext
    } catch (_) {
      return null
    }
  }

  startSnakeMusic() {
    if (!this.snakeMusicEnabled || this.snakeMusicTimer) return
    const audio = this.ensureSnakeAudio()
    if (!audio) return
    // A four-part, 16-second C major chiptune with a bass line and breathing room.
    const C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880
    const C6 = 1046.5, D6 = 1174.66
    const melody = [
      E5, G5, A5, G5, E5, D5, C5, D5, E5, G5, E5, D5, C5, null, D5, E5,
      G5, A5, C6, A5, G5, E5, D5, E5, G5, A5, G5, E5, D5, null, C5, D5,
      E5, G5, A5, C6, D6, C6, A5, G5, E5, G5, A5, G5, E5, D5, C5, null,
      G5, E5, D5, C5, D5, E5, G5, E5, D5, C5, D5, E5, D5, C5, C5, null
    ]
    const bass = [130.81, 98, 110, 82.41, 87.31, 130.81, 98, 98]
    const beat = 0.25
    const phraseLength = melody.length * beat
    const startAt = audio.currentTime + 0.04
    melody.forEach((frequency, index) => {
      if (!frequency) return
      const at = startAt + index * beat
      this.playSnakeTone(frequency, at, beat * 0.7, "square", 0.12, "music")
      if (index % 8 === 0) this.playSnakeTone(bass[Math.floor(index / 8)], at, beat * 3.5, "triangle", 0.19, "music")
    })
    this.snakeMusicTimer = window.setTimeout(() => {
      this.snakeMusicTimer = null
      this.startSnakeMusic()
    }, phraseLength * 1000 - 20)
  }

  stopSnakeMusic() {
    if (this.snakeMusicTimer) window.clearTimeout(this.snakeMusicTimer)
    this.snakeMusicTimer = null
    if (this.snakeOscillators?.music) {
      this.snakeOscillators.music.forEach(oscillator => {
        try { oscillator.stop() } catch (_) { /* It may have ended already. */ }
      })
      this.snakeOscillators.music.clear()
    }
  }

  playSnakeEatSound() {
    if (!this.snakeEffectsEnabled) return
    const audio = this.ensureSnakeAudio()
    if (!audio) return
    const at = audio.currentTime + 0.01
    this.playSnakeTone(1046.5, at, 0.075, "square", 0.25, "effects")
    this.playSnakeTone(1318.51, at + 0.07, 0.09, "square", 0.22, "effects")
    this.playSnakeTone(1567.98, at + 0.14, 0.14, "square", 0.18, "effects")
  }

  playSnakeCrashSound() {
    if (!this.snakeEffectsEnabled) return
    const audio = this.ensureSnakeAudio()
    if (!audio) return
    const at = audio.currentTime + 0.01
    this.playSnakeTone(220, at, 0.18, "sawtooth", 0.35, "effects")
    this.playSnakeTone(146.83, at + 0.13, 0.22, "square", 0.3, "effects")
    this.playSnakeTone(73.42, at + 0.29, 0.3, "triangle", 0.4, "effects")
  }

  playSnakeTone(frequency, at, duration, wave, volume, track) {
    const audio = this.snakeAudioContext
    const destination = track === "music" ? this.snakeMusicGain : this.snakeEffectsGain
    if (!audio || !destination) return
    const oscillator = audio.createOscillator()
    const envelope = audio.createGain()
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(frequency, at)
    envelope.gain.setValueAtTime(0.0001, at)
    envelope.gain.linearRampToValueAtTime(volume, at + 0.008)
    envelope.gain.setValueAtTime(volume, at + duration * 0.68)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    oscillator.connect(envelope)
    envelope.connect(destination)
    if (!this.snakeOscillators) this.snakeOscillators = { music: new Set(), effects: new Set() }
    this.snakeOscillators[track].add(oscillator)
    oscillator.onended = () => { this.snakeOscillators[track].delete(oscillator); oscillator.disconnect(); envelope.disconnect() }
    oscillator.start(at)
    oscillator.stop(at + duration + 0.005)
  }

  placeSnakeFood() {
    const empty = []
    for (let y = 0; y < snakeGrid; y++) {
      for (let x = 0; x < snakeGrid; x++) {
        if (!this.snakeBody.some(part => part.x === x && part.y === y)) empty.push({ x, y })
      }
    }
    this.snakeFood = empty[Math.floor(Math.random() * empty.length)] || { x: 0, y: 0 }
  }

  drawSnake() {
    const ctx = this.snakeContext
    const size = this.snakeCanvasTarget.width / snakeGrid
    const styles = getComputedStyle(document.documentElement)
    const color = name => styles.getPropertyValue(name).trim()
    ctx.clearRect(0, 0, this.snakeCanvasTarget.width, this.snakeCanvasTarget.height)
    ctx.fillStyle = color("--panel")
    ctx.fillRect(0, 0, this.snakeCanvasTarget.width, this.snakeCanvasTarget.height)
    ctx.strokeStyle = color("--tile")
    ctx.lineWidth = 1
    for (let i = 1; i < snakeGrid; i++) {
      ctx.beginPath(); ctx.moveTo(i * size, 0); ctx.lineTo(i * size, this.snakeCanvasTarget.height); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, i * size); ctx.lineTo(this.snakeCanvasTarget.width, i * size); ctx.stroke()
    }
    this.snakeBody.forEach((part, index) => {
      ctx.fillStyle = index === 0 ? color("--cyan") : color("--pink")
      ctx.fillRect(part.x * size + 2, part.y * size + 2, size - 4, size - 4)
    })
    ctx.fillStyle = color("--pink")
    ctx.fillRect(this.snakeFood.x * size + size * 0.22, this.snakeFood.y * size + size * 0.22, size * 0.56, size * 0.56)
    if (["ready", "paused", "over"].includes(this.snakeState)) {
      ctx.fillStyle = color("--shadow") + "99"
      ctx.fillRect(0, 0, this.snakeCanvasTarget.width, this.snakeCanvasTarget.height)
      ctx.fillStyle = color("--ink")
      ctx.textAlign = "center"
      ctx.font = "bold 20px Courier New"
      ctx.fillText(this.snakeState === "ready" ? "READY PLAYER ONE?" : this.snakeState === "paused" ? "PAUSED" : "GAME OVER", this.snakeCanvasTarget.width / 2, this.snakeCanvasTarget.height / 2)
    }
  }

  setSnakeStatus(message, icon, caption) {
    this.snakeStatusTarget.textContent = message
    this.snakeStatusIconTarget.textContent = icon
    this.snakeStatusIconTarget.className = "turn-indicator turn-x"
    this.snakePanel.querySelector(".snake-message .turn-caption").textContent = caption
  }

  scheduleSnakeTick() {
    this.stopSnakeTimer()
    this.snakeTimer = window.setTimeout(() => this.tickSnake(), Math.max(80, 165 - this.snakePoints / 2))
  }

  stopSnakeTimer() {
    if (this.snakeTimer) window.clearTimeout(this.snakeTimer)
    this.snakeTimer = null
  }

  readSnakeBestScore() {
    try { return Number(localStorage.getItem("playroom-snake-best")) || 0 } catch (_) { return 0 }
  }

  get snakePanel() {
    return document.querySelector('[data-game-panel="snake"]')
  }

  newGame() {
    this.roundNumber++
    this.roundTarget.textContent = `ROUND ${String(this.roundNumber).padStart(2, "0")}`
    this.resetBoard()
    this.renderTurn()
  }

  toggleTheme() {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"
    this.setTheme(nextTheme)
    try { localStorage.setItem("playroom-theme", nextTheme) } catch (_) { /* Theme still works for this page. */ }
  }

  initializeTheme() {
    let savedTheme
    try { savedTheme = localStorage.getItem("playroom-theme") } catch (_) { /* Use the system preference when storage is unavailable. */ }
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches
    this.setTheme(savedTheme || (prefersDark ? "dark" : "light"))
  }

  setTheme(theme) {
    document.documentElement.dataset.theme = theme
    const isDark = theme === "dark"
    this.themeButtonTarget.setAttribute("aria-pressed", String(isDark))
    this.themeButtonTarget.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`)
    this.themeButtonTarget.title = `Switch to ${isDark ? "light" : "dark"} mode`
    this.themeButtonTarget.firstElementChild.textContent = isDark ? "☀" : "☾"
  }

  async playWinSound() {
    try {
      const audio = this.getAudioContext()
      if (!audio) return
      if (audio.state === "suspended") await audio.resume()

      // Original square-wave arcade fanfare, about 2.6 seconds long.
      const notes = [
        [523.25, 0.14], [659.25, 0.14], [783.99, 0.14], [1046.5, 0.28],
        [783.99, 0.14], [1046.5, 0.14], [1318.51, 0.14], [1567.98, 0.32],
        [1318.51, 0.14], [1567.98, 0.14], [1760, 0.14], [2093, 0.56]
      ]
      let offset = 0
      const start = audio.currentTime + 0.04

      notes.forEach(([frequency, duration], index) => {
        const at = start + offset
        this.playChiptuneNote(audio, frequency, at, duration, "square", index === notes.length - 1 ? 0.075 : 0.055)
        if (index % 3 === 0) {
          this.playChiptuneNote(audio, frequency / 2, at, Math.min(duration, 0.2), "triangle", 0.018)
        }
        offset += duration + 0.018
      })
    } catch (_) {
      // Audio can be unavailable if the browser or device has muted it.
    }
  }

  async playMoveSound(player) {
    try {
      const audio = this.getAudioContext()
      if (!audio) return
      if (audio.state === "suspended") await audio.resume()
      const pitch = player === "X" ? 660 : 880
      this.playChiptuneNote(audio, pitch, audio.currentTime + 0.01, 0.085, "square", 0.035)
    } catch (_) {
      // Audio can be unavailable if the browser or device has muted it.
    }
  }

  getAudioContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return null
    if (!this.audioContext || this.audioContext.state === "closed") {
      this.audioContext = new AudioContextClass()
    }
    return this.audioContext
  }

  playChiptuneNote(audio, frequency, at, duration, wave, volume) {
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(frequency, at)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.linearRampToValueAtTime(volume, at + 0.008)
    gain.gain.setValueAtTime(volume, at + duration * 0.72)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    oscillator.connect(gain)
    gain.connect(audio.destination)
    oscillator.onended = () => {
      oscillator.disconnect()
      gain.disconnect()
    }
    oscillator.start(at)
    oscillator.stop(at + duration + 0.005)
  }

  resetBoard() {
    this.board = Array(9).fill(null)
    this.turn = "X"
    this.finished = false
    this.cellTargets.forEach((cell, index) => {
      cell.textContent = ""
      cell.className = "cell select-none"
      cell.setAttribute("aria-label", `Row ${Math.floor(index / 3) + 1}, column ${index % 3 + 1}, empty`)
    })
  }

  renderTurn() {
    this.indicatorTarget.textContent = this.turn === "X" ? "×" : "○"
    this.indicatorTarget.className = `turn-indicator turn-${this.turn.toLowerCase()}`
    this.statusTarget.textContent = `Player ${this.turn}’s turn`
    this.scoreCardXTarget.classList.toggle("is-active", this.turn === "X")
    this.scoreCardOTarget.classList.toggle("is-active", this.turn === "O")
  }
}
