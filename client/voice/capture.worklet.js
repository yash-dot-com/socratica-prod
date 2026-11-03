// Native browser capture, streamed as 16 kHz mono PCM16 in 50 ms packets.
class VoiceCapture extends AudioWorkletProcessor {
 constructor() {
  super()
  this.inFlight = 0
  this.droppedMs = 0
  this.port.onmessage = ({ data }) => { if (data?.type === 'ack') this.inFlight = Math.max(0, this.inFlight - 1) }
  this.output = new Int16Array(800)
  this.count = 0
  this.nextSample = 0
  this.inputIndex = 0
  this.previous = 0
  this.filtered = 0
  this.energy = 0
  this.filterWeight = 1 - Math.exp(-2 * Math.PI * 6500 / sampleRate)
 }
 process(inputs) {
  const input = inputs[0]?.[0]
  if (!input) return true
  for (let i = 0; i < input.length; i++) {
   this.filtered += this.filterWeight * (input[i] - this.filtered)
   while (this.nextSample <= this.inputIndex) {
    const fraction = Math.max(0, Math.min(1, this.nextSample - (this.inputIndex - 1)))
    const sample = this.previous + fraction * (this.filtered - this.previous)
    this.output[this.count++] = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)))
    this.energy += sample * sample
    this.nextSample += sampleRate / 16000
    if (this.count === this.output.length) {
     const buffer = this.output.buffer
     // At most 200 ms may wait on the UI thread. Never spool minutes of old audio.
     if (this.inFlight < 4) {
      this.port.postMessage({ audio: buffer, rms: Math.sqrt(this.energy / this.count), capturedAt: currentTime, droppedMs: this.droppedMs }, [buffer])
      this.inFlight++
      this.droppedMs = 0
     } else this.droppedMs += 50
     this.output = new Int16Array(800)
     this.count = 0
     this.energy = 0
    }
   }
   this.previous = this.filtered
   this.inputIndex++
  }
  return true
 }
}
registerProcessor('voice-capture', VoiceCapture)
