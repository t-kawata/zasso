// FiveOS cross-platform audio probe.
//
// This is infrastructure evidence, not a microphone-quality claim. It opens
// real streams on the selected OS backend, reports endpoint identifiers, and
// measures bounded capture, playback, or full duplex.

use std::fs;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, SampleFormat, SizedSample, StreamConfig};

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn usage() -> ! {
    eprintln!(
        "usage: fiveos-audio-probe <devices|capture|play|duplex|stream> [--device NAME] [--seconds N] [--file WAV] [--start SECONDS] [--duration SECONDS] [--loop] [--json]"
    );
    std::process::exit(2);
}

#[derive(Debug)]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
struct Options {
    command: String,
    device: Option<String>,
    seconds: u64,
    file: Option<String>,
    start_seconds: f64,
    duration_seconds: Option<f64>,
    looping: bool,
    json: bool,
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn parse_from(args: impl Iterator<Item = String>) -> Result<Options, String> {
    let mut args = args;
    let command = args.next().ok_or_else(|| "missing command".to_string())?;
    let mut options = Options {
        command,
        device: None,
        seconds: 3,
        file: None,
        start_seconds: 0.0,
        duration_seconds: None,
        looping: false,
        json: false,
    };
    while let Some(argument) = args.next() {
        match argument.as_str() {
            "--device" => options.device = args.next(),
            "--seconds" => {
                options.seconds = args
                    .next()
                    .and_then(|value| value.parse().ok())
                    .ok_or_else(|| "--seconds requires an integer".to_string())?
            }
            "--file" => {
                options.file = Some(
                    args.next()
                        .ok_or_else(|| "--file requires a path".to_string())?,
                )
            }
            "--start" => {
                options.start_seconds = args
                    .next()
                    .and_then(|value| value.parse().ok())
                    .ok_or_else(|| "--start requires seconds".to_string())?
            }
            "--duration" => {
                options.duration_seconds = Some(
                    args.next()
                        .and_then(|value| value.parse().ok())
                        .ok_or_else(|| "--duration requires seconds".to_string())?,
                )
            }
            "--loop" => options.looping = true,
            "--json" => options.json = true,
            other => return Err(format!("unknown argument: {other}")),
        }
    }
    Ok(options)
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn parse() -> Options {
    match parse_from(std::env::args().skip(1)) {
        Ok(options) => options,
        Err(error) => {
            eprintln!("[fiveos-audio] {error}");
            usage();
        }
    }
}

// ALSA enumerates a "Discard all samples" endpoint before any real hardware.
// Selecting it proves nothing, so a real endpoint wins when none is requested.
fn is_placeholder_device(name: &str) -> bool {
    name.contains("Discard") || name.eq_ignore_ascii_case("null")
}

// ALSA enumerates plugin PCMs before hardware. "default" is the route the
// distribution configured (Pulse on the Ubuntu guest), so it outranks both a
// raw hardware name and the null placeholder.
fn device_rank(name: &str) -> u8 {
    if name == "default" {
        0
    } else if name.to_ascii_lowercase().contains("pulseaudio") {
        1
    } else if is_placeholder_device(name) {
        3
    } else {
        2
    }
}

fn find_device(
    devices: impl Iterator<Item = cpal::Device>,
    requested: &Option<String>,
) -> Option<cpal::Device> {
    let mut best: Option<(u8, cpal::Device)> = None;
    for device in devices {
        let name = device
            .description()
            .map(|description| description.name().to_string())
            .unwrap_or_default();
        if let Some(wanted) = requested {
            if name == wanted.as_str() {
                return Some(device);
            }
            continue;
        }
        let rank = device_rank(&name);
        if best.as_ref().map(|(current, _)| rank < *current).unwrap_or(true) {
            best = Some((rank, device));
        }
    }
    if requested.is_some() {
        None
    } else {
        best.map(|(_, device)| device)
    }
}

// The microphone test asset is 16-bit mono PCM. Rejecting anything else keeps
// the feeder honest: a silent resampling mistake cannot hide behind a decoder
// that guessed the wrong layout.
#[derive(Debug)]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
struct WavAudio {
    sample_rate: u32,
    samples: Vec<f32>,
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn parse_wav(bytes: &[u8]) -> Result<WavAudio, String> {
    if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err("not a RIFF/WAVE file".to_string());
    }
    let mut offset = 12usize;
    let mut sample_rate = None;
    let mut channels = None;
    let mut bits = None;
    let mut format_tag = None;
    let mut data: Option<(usize, usize)> = None;
    while offset + 8 <= bytes.len() {
        let id = &bytes[offset..offset + 4];
        let size = u32::from_le_bytes(
            bytes[offset + 4..offset + 8]
                .try_into()
                .map_err(|_| "truncated chunk header".to_string())?,
        ) as usize;
        let start = offset + 8;
        let end = start
            .checked_add(size)
            .ok_or_else(|| "chunk size overflow".to_string())?;
        if end > bytes.len() {
            return Err("truncated WAV chunk".to_string());
        }
        if id == b"fmt " {
            if size < 16 {
                return Err("short fmt chunk".to_string());
            }
            format_tag = Some(u16::from_le_bytes([bytes[start], bytes[start + 1]]));
            channels = Some(u16::from_le_bytes([bytes[start + 2], bytes[start + 3]]));
            sample_rate = Some(u32::from_le_bytes([
                bytes[start + 4],
                bytes[start + 5],
                bytes[start + 6],
                bytes[start + 7],
            ]));
            bits = Some(u16::from_le_bytes([bytes[start + 14], bytes[start + 15]]));
        } else if id == b"data" {
            data = Some((start, size));
        }
        offset = end + (size & 1);
    }
    let format_tag = format_tag.ok_or_else(|| "missing fmt chunk".to_string())?;
    let channels = channels.ok_or_else(|| "missing channel count".to_string())?;
    let sample_rate = sample_rate.ok_or_else(|| "missing sample rate".to_string())?;
    let bits = bits.ok_or_else(|| "missing bit depth".to_string())?;
    let (data_start, data_size) = data.ok_or_else(|| "missing data chunk".to_string())?;
    if format_tag != 1 {
        return Err("only PCM WAV is supported".to_string());
    }
    if channels != 1 {
        return Err("only mono WAV is supported".to_string());
    }
    if bits != 16 {
        return Err("only 16-bit WAV is supported".to_string());
    }
    let frame_count = data_size / 2;
    let mut samples = Vec::with_capacity(frame_count);
    for index in 0..frame_count {
        let position = data_start + index * 2;
        let value = i16::from_le_bytes([bytes[position], bytes[position + 1]]);
        samples.push(value as f32 / 32768.0);
    }
    if samples.is_empty() {
        return Err("WAV contains no audio frames".to_string());
    }
    Ok(WavAudio {
        sample_rate,
        samples,
    })
}

// A cursor over one segment of the source. The audio callback advances it at
// the device rate while the source stays at its native rate, so 16 kHz speech
// reaches a 48 kHz loopback without pre-expanding the whole file in memory.
#[derive(Debug)]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
struct StreamSource {
    samples: Vec<f32>,
    source_rate: u32,
    start_frame: usize,
    end_frame: usize,
    position: f64,
    looping: bool,
    finished: bool,
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
impl StreamSource {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn new(
        audio: WavAudio,
        start_seconds: f64,
        duration_seconds: Option<f64>,
        looping: bool,
    ) -> Result<Self, String> {
        if start_seconds < 0.0 {
            return Err("--start must not be negative".to_string());
        }
        let start_frame = (start_seconds * audio.sample_rate as f64).round() as usize;
        if start_frame >= audio.samples.len() {
            return Err("--start is beyond the end of the file".to_string());
        }
        let requested_end = match duration_seconds {
            Some(duration) => {
                if duration <= 0.0 {
                    return Err("--duration must be positive".to_string());
                }
                start_frame + (duration * audio.sample_rate as f64).round() as usize
            }
            None => audio.samples.len(),
        };
        let end_frame = requested_end.min(audio.samples.len());
        if end_frame <= start_frame {
            return Err("--duration selects no audio".to_string());
        }
        Ok(Self {
            samples: audio.samples,
            source_rate: audio.sample_rate,
            start_frame,
            end_frame,
            position: 0.0,
            looping,
            finished: false,
        })
    }

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn segment_len(&self) -> usize {
        self.end_frame - self.start_frame
    }

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn is_finished(&self) -> bool {
        self.finished
    }

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn next_sample(&mut self, device_rate: u32) -> f32 {
        if self.finished || device_rate == 0 {
            return 0.0;
        }
        let absolute = self.start_frame as f64 + self.position;
        let index = absolute.floor() as usize;
        let fraction = absolute - index as f64;
        let current = self.samples[index];
        let following = if index + 1 < self.end_frame {
            self.samples[index + 1]
        } else {
            current
        };
        let value = current + (following - current) * fraction as f32;
        self.position += self.source_rate as f64 / device_rate as f64;
        if self.position >= self.segment_len() as f64 {
            if self.looping {
                self.position %= self.segment_len() as f64;
            } else {
                self.finished = true;
            }
        }
        value
    }
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn stats(samples: &[f32]) -> (usize, f32, f32, f32) {
    if samples.is_empty() {
        return (0, 0.0, 0.0, 0.0);
    }
    let mut minimum = f32::MAX;
    let mut maximum = f32::MIN;
    let mut sum = 0.0f64;
    for sample in samples {
        minimum = minimum.min(*sample);
        maximum = maximum.max(*sample);
        sum += (*sample as f64) * (*sample as f64);
    }
    let rms = (sum / samples.len() as f64).sqrt() as f32;
    (samples.len(), minimum, maximum, rms)
}

fn input_stream<T>(
    device: &cpal::Device,
    config: StreamConfig,
    seconds: u64,
) -> Result<Vec<f32>, String>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    let collected = Arc::new(Mutex::new(Vec::<f32>::new()));
    let sink = Arc::clone(&collected);
    let stream = device
        .build_input_stream(
            config,
            move |data: &[T], _| {
                if let Ok(mut buffer) = sink.lock() {
                    for sample in data {
                        buffer.push(sample.to_sample::<f32>());
                    }
                }
            },
            |error| eprintln!("[fiveos-audio] input stream error: {error}"),
            None,
        )
        .map_err(|error| format!("input stream: {error}"))?;
    stream
        .play()
        .map_err(|error| format!("input play: {error}"))?;
    thread::sleep(Duration::from_secs(seconds));
    drop(stream);
    let result = collected
        .lock()
        .map(|buffer| buffer.clone())
        .unwrap_or_default();
    Ok(result)
}

fn output_stream<T>(device: &cpal::Device, config: StreamConfig, seconds: u64) -> Result<(), String>
where
    T: SizedSample + FromSample<f32>,
{
    let sample_rate = config.sample_rate as f32;
    let channels = config.channels as usize;
    let step = 2.0 * std::f32::consts::PI * 1000.0 / sample_rate;
    let mut phase = 0.0f32;
    let frames = Arc::new(Mutex::new(0u64));
    let counter = Arc::clone(&frames);
    let stream = device
        .build_output_stream(
            config,
            move |data: &mut [T], _| {
                for frame in data.chunks_mut(channels) {
                    let value = (phase.sin() * 0.05) as f32;
                    for sample in frame {
                        *sample = T::from_sample(value);
                    }
                    phase += step;
                    if phase > 2.0 * std::f32::consts::PI {
                        phase -= 2.0 * std::f32::consts::PI;
                    }
                }
                if let Ok(mut count) = counter.lock() {
                    *count += (data.len() / channels) as u64;
                }
            },
            |error| eprintln!("[fiveos-audio] output stream error: {error}"),
            None,
        )
        .map_err(|error| format!("output stream: {error}"))?;
    stream
        .play()
        .map_err(|error| format!("output play: {error}"))?;
    thread::sleep(Duration::from_secs(seconds));
    drop(stream);
    Ok(())
}

fn capture(device: &cpal::Device, seconds: u64) -> Result<Vec<f32>, String> {
    let supported = device
        .default_input_config()
        .map_err(|error| format!("default input: {error}"))?;
    let format = supported.sample_format();
    let config = supported.config();
    match format {
        SampleFormat::F32 => input_stream::<f32>(device, config, seconds),
        SampleFormat::F64 => input_stream::<f64>(device, config, seconds),
        SampleFormat::I8 => input_stream::<i8>(device, config, seconds),
        SampleFormat::I16 => input_stream::<i16>(device, config, seconds),
        SampleFormat::I32 => input_stream::<i32>(device, config, seconds),
        SampleFormat::I64 => input_stream::<i64>(device, config, seconds),
        SampleFormat::U8 => input_stream::<u8>(device, config, seconds),
        SampleFormat::U16 => input_stream::<u16>(device, config, seconds),
        SampleFormat::U32 => input_stream::<u32>(device, config, seconds),
        SampleFormat::U64 => input_stream::<u64>(device, config, seconds),
        other => Err(format!("unsupported input sample format: {other:?}")),
    }
}

fn play(device: &cpal::Device, seconds: u64) -> Result<(), String> {
    let supported = device
        .default_output_config()
        .map_err(|error| format!("default output: {error}"))?;
    let format = supported.sample_format();
    let config = supported.config();
    match format {
        SampleFormat::F32 => output_stream::<f32>(device, config, seconds),
        SampleFormat::F64 => output_stream::<f64>(device, config, seconds),
        SampleFormat::I8 => output_stream::<i8>(device, config, seconds),
        SampleFormat::I16 => output_stream::<i16>(device, config, seconds),
        SampleFormat::I32 => output_stream::<i32>(device, config, seconds),
        SampleFormat::I64 => output_stream::<i64>(device, config, seconds),
        SampleFormat::U8 => output_stream::<u8>(device, config, seconds),
        SampleFormat::U16 => output_stream::<u16>(device, config, seconds),
        SampleFormat::U32 => output_stream::<u32>(device, config, seconds),
        SampleFormat::U64 => output_stream::<u64>(device, config, seconds),
        other => Err(format!("unsupported output sample format: {other:?}")),
    }
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn stream_output<T>(
    device: &cpal::Device,
    config: StreamConfig,
    source: StreamSource,
    seconds: u64,
) -> Result<(u64, bool), String>
where
    T: SizedSample + FromSample<f32>,
{
    let device_rate = config.sample_rate;
    let channels = config.channels as usize;
    let source = Arc::new(Mutex::new(source));
    let frames = Arc::new(AtomicU64::new(0));
    let finished = Arc::new(AtomicBool::new(false));
    let counter = Arc::clone(&frames);
    let done = Arc::clone(&finished);
    let stream = device
        .build_output_stream(
            config,
            move |data: &mut [T], _| {
                if let Ok(mut source) = source.lock() {
                    for frame in data.chunks_mut(channels) {
                        let value = source.next_sample(device_rate);
                        for sample in frame {
                            *sample = T::from_sample(value);
                        }
                    }
                    counter.fetch_add((data.len() / channels) as u64, Ordering::Relaxed);
                    if source.is_finished() {
                        done.store(true, Ordering::Relaxed);
                    }
                }
            },
            |error| eprintln!("[fiveos-audio] output stream error: {error}"),
            None,
        )
        .map_err(|error| format!("output stream: {error}"))?;
    stream
        .play()
        .map_err(|error| format!("output play: {error}"))?;
    let deadline = Instant::now() + Duration::from_secs(seconds);
    while Instant::now() < deadline && !finished.load(Ordering::Relaxed) {
        thread::sleep(Duration::from_millis(50));
    }
    drop(stream);
    Ok((frames.load(Ordering::Relaxed), finished.load(Ordering::Relaxed)))
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn stream(
    device: &cpal::Device,
    source: StreamSource,
    seconds: u64,
) -> Result<(u64, bool, u32, u16), String> {
    let supported = device
        .default_output_config()
        .map_err(|error| format!("default output: {error}"))?;
    let format = supported.sample_format();
    let config = supported.config();
    let device_rate = config.sample_rate;
    let channels = config.channels;
    let result = match format {
        SampleFormat::F32 => stream_output::<f32>(device, config, source, seconds),
        SampleFormat::F64 => stream_output::<f64>(device, config, source, seconds),
        SampleFormat::I8 => stream_output::<i8>(device, config, source, seconds),
        SampleFormat::I16 => stream_output::<i16>(device, config, source, seconds),
        SampleFormat::I32 => stream_output::<i32>(device, config, source, seconds),
        SampleFormat::I64 => stream_output::<i64>(device, config, source, seconds),
        SampleFormat::U8 => stream_output::<u8>(device, config, source, seconds),
        SampleFormat::U16 => stream_output::<u16>(device, config, source, seconds),
        SampleFormat::U32 => stream_output::<u32>(device, config, source, seconds),
        SampleFormat::U64 => stream_output::<u64>(device, config, source, seconds),
        other => Err(format!("unsupported output sample format: {other:?}")),
    };
    let (frames, finished) = result?;
    Ok((frames, finished, device_rate, channels))
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn json_escape(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
fn main() {
    let options = parse();
    let host = cpal::default_host();

    match options.command.as_str() {
        "devices" => {
            let inputs: Vec<String> = host
                .input_devices()
                .map(|devices| {
                    devices
                        .filter_map(|device| {
                            device.description().ok().map(|d| d.name().to_string())
                        })
                        .collect()
                })
                .unwrap_or_default();
            let outputs: Vec<String> = host
                .output_devices()
                .map(|devices| {
                    devices
                        .filter_map(|device| {
                            device.description().ok().map(|d| d.name().to_string())
                        })
                        .collect()
                })
                .unwrap_or_default();
            if options.json {
                println!(
                    "{{\"inputs\":[{}],\"outputs\":[{}]}}",
                    inputs
                        .iter()
                        .map(|name| format!("\"{}\"", json_escape(name)))
                        .collect::<Vec<_>>()
                        .join(","),
                    outputs
                        .iter()
                        .map(|name| format!("\"{}\"", json_escape(name)))
                        .collect::<Vec<_>>()
                        .join(",")
                );
            } else {
                for name in &inputs {
                    println!("input: {name}");
                }
                for name in &outputs {
                    println!("output: {name}");
                }
            }
        }
        "capture" => {
            let inputs = match host.input_devices() {
                Ok(devices) => devices,
                Err(error) => {
                    eprintln!("[fiveos-audio] input enumeration: {error}");
                    std::process::exit(1);
                }
            };
            let device = find_device(inputs, &options.device);
            let device = match device {
                Some(value) => value,
                None => {
                    eprintln!("[fiveos-audio] input device not found");
                    std::process::exit(3);
                }
            };
            let name = device
                .description()
                .map(|d| d.name().to_string())
                .unwrap_or_else(|_| "unknown".to_string());
            match capture(&device, options.seconds) {
                Ok(samples) => {
                    let (frames, minimum, maximum, rms) = stats(&samples);
                    if options.json {
                        println!(
                            "{{\"device\":\"{}\",\"frames\":{},\"min\":{},\"max\":{},\"rms\":{}}}",
                            json_escape(&name),
                            frames,
                            minimum,
                            maximum,
                            rms
                        );
                    } else {
                        println!("{name}: frames={frames} min={minimum} max={maximum} rms={rms}");
                    }
                }
                Err(error) => {
                    eprintln!("[fiveos-audio] {error}");
                    std::process::exit(1);
                }
            }
        }
        "play" => {
            let outputs = match host.output_devices() {
                Ok(devices) => devices,
                Err(error) => {
                    eprintln!("[fiveos-audio] output enumeration: {error}");
                    std::process::exit(1);
                }
            };
            let device = find_device(outputs, &options.device);
            let device = match device {
                Some(value) => value,
                None => {
                    eprintln!("[fiveos-audio] output device not found");
                    std::process::exit(3);
                }
            };
            if let Err(error) = play(&device, options.seconds) {
                eprintln!("[fiveos-audio] {error}");
                std::process::exit(1);
            }
            if options.json {
                println!("{{\"played\":{}}}", options.seconds);
            }
        }
        "stream" => {
            let file = match options.file.as_deref() {
                Some(value) => value,
                None => {
                    eprintln!("[fiveos-audio] stream requires --file");
                    std::process::exit(2);
                }
            };
            let bytes = match fs::read(file) {
                Ok(value) => value,
                Err(error) => {
                    eprintln!("[fiveos-audio] read {file}: {error}");
                    std::process::exit(1);
                }
            };
            let audio = match parse_wav(&bytes) {
                Ok(value) => value,
                Err(error) => {
                    eprintln!("[fiveos-audio] {file}: {error}");
                    std::process::exit(1);
                }
            };
            let source_rate = audio.sample_rate;
            let source = match StreamSource::new(
                audio,
                options.start_seconds,
                options.duration_seconds,
                options.looping,
            ) {
                Ok(value) => value,
                Err(error) => {
                    eprintln!("[fiveos-audio] {error}");
                    std::process::exit(1);
                }
            };
            let outputs = match host.output_devices() {
                Ok(devices) => devices,
                Err(error) => {
                    eprintln!("[fiveos-audio] output enumeration: {error}");
                    std::process::exit(1);
                }
            };
            let device = find_device(outputs, &options.device);
            let device = match device {
                Some(value) => value,
                None => {
                    eprintln!("[fiveos-audio] output device not found");
                    std::process::exit(3);
                }
            };
            let name = device
                .description()
                .map(|d| d.name().to_string())
                .unwrap_or_else(|_| "unknown".to_string());
            match stream(&device, source, options.seconds) {
                Ok((frames, finished, device_rate, channels)) => {
                    if options.json {
                        println!(
                            "{{\"file\":\"{}\",\"device\":\"{}\",\"source_rate\":{},\"device_rate\":{},\"channels\":{},\"seconds\":{},\"frames\":{},\"finished\":{}}}",
                            json_escape(file),
                            json_escape(&name),
                            source_rate,
                            device_rate,
                            channels,
                            options.seconds,
                            frames,
                            finished
                        );
                    }
                }
                Err(error) => {
                    eprintln!("[fiveos-audio] {error}");
                    std::process::exit(1);
                }
            }
        }
        "duplex" => {
            let inputs = match host.input_devices() {
                Ok(devices) => devices,
                Err(error) => {
                    eprintln!("[fiveos-audio] input enumeration: {error}");
                    std::process::exit(1);
                }
            };
            let outputs = match host.output_devices() {
                Ok(devices) => devices,
                Err(error) => {
                    eprintln!("[fiveos-audio] output enumeration: {error}");
                    std::process::exit(1);
                }
            };
            let input = find_device(inputs, &options.device);
            let output = find_device(outputs, &options.device);
            let input = match input {
                Some(value) => value,
                None => {
                    eprintln!("[fiveos-audio] input device not found");
                    std::process::exit(3);
                }
            };
            let output = match output {
                Some(value) => value,
                None => {
                    eprintln!("[fiveos-audio] output device not found");
                    std::process::exit(3);
                }
            };
            let capture_handle = {
                let seconds = options.seconds;
                thread::spawn(move || capture(&input, seconds))
            };
            if let Err(error) = play(&output, options.seconds) {
                eprintln!("[fiveos-audio] {error}");
                std::process::exit(1);
            }
            match capture_handle
                .join()
                .unwrap_or_else(|_| Err("capture thread".into()))
            {
                Ok(samples) => {
                    let (frames, minimum, maximum, rms) = stats(&samples);
                    if options.json {
                        println!(
                            "{{\"duplex\":true,\"frames\":{},\"min\":{},\"max\":{},\"rms\":{}}}",
                            frames, minimum, maximum, rms
                        );
                    } else {
                        println!("duplex frames={frames} min={minimum} max={maximum} rms={rms}");
                    }
                }
                Err(error) => {
                    eprintln!("[fiveos-audio] {error}");
                    std::process::exit(1);
                }
            }
        }
        _ => usage(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn wav_bytes(
        format_tag: u16,
        channels: u16,
        bits: u16,
        sample_rate: u32,
        samples: &[i16],
    ) -> Vec<u8> {
        let block_align = channels * bits / 8;
        let byte_rate = sample_rate * block_align as u32;
        let data_len = (samples.len() * 2) as u32;
        let mut bytes = Vec::new();
        bytes.extend_from_slice(b"RIFF");
        bytes.extend_from_slice(&(36 + data_len).to_le_bytes());
        bytes.extend_from_slice(b"WAVE");
        bytes.extend_from_slice(b"fmt ");
        bytes.extend_from_slice(&16u32.to_le_bytes());
        bytes.extend_from_slice(&format_tag.to_le_bytes());
        bytes.extend_from_slice(&channels.to_le_bytes());
        bytes.extend_from_slice(&sample_rate.to_le_bytes());
        bytes.extend_from_slice(&byte_rate.to_le_bytes());
        bytes.extend_from_slice(&block_align.to_le_bytes());
        bytes.extend_from_slice(&bits.to_le_bytes());
        bytes.extend_from_slice(b"data");
        bytes.extend_from_slice(&data_len.to_le_bytes());
        for sample in samples {
            bytes.extend_from_slice(&sample.to_le_bytes());
        }
        bytes
    }

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn mono_source(samples: &[f32], rate: u32) -> StreamSource {
        StreamSource::new(
            WavAudio {
                sample_rate: rate,
                samples: samples.to_vec(),
            },
            0.0,
            None,
            false,
        )
        .expect("source")
    }

    #[test]
    fn default_route_beats_raw_hardware() {
        assert!(device_rank("default") < device_rank("HD-Audio Generic, Generic Analog"));
    }

    #[test]
    fn pulse_route_beats_raw_hardware() {
        assert!(device_rank("PulseAudio Sound Server") < device_rank("HD-Audio Generic"));
    }

    #[test]
    fn hardware_beats_the_null_placeholder() {
        assert!(device_rank("HD-Audio Generic") < device_rank("Discard all samples"));
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn parses_pcm16_mono_wav() {
        let bytes = wav_bytes(1, 1, 16, 16000, &[0, 16384, -16384]);
        let audio = parse_wav(&bytes).expect("valid wav");
        assert_eq!(audio.sample_rate, 16000);
        assert_eq!(audio.samples.len(), 3);
        assert!((audio.samples[1] - 0.5).abs() < 1e-6);
        assert!((audio.samples[2] + 0.5).abs() < 1e-6);
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn rejects_stereo_wav() {
        let bytes = wav_bytes(1, 2, 16, 16000, &[0, 0]);
        let error = parse_wav(&bytes).expect_err("stereo must fail");
        assert!(error.contains("mono"), "{error}");
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn rejects_non_pcm_wav() {
        let bytes = wav_bytes(3, 1, 16, 16000, &[0, 0]);
        let error = parse_wav(&bytes).expect_err("float must fail");
        assert!(error.contains("PCM"), "{error}");
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn rejects_wrong_bit_depth() {
        let bytes = wav_bytes(1, 1, 8, 16000, &[0, 0]);
        let error = parse_wav(&bytes).expect_err("8-bit must fail");
        assert!(error.contains("16-bit"), "{error}");
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn resampling_interpolates_between_source_frames() {
        let mut source = mono_source(&[0.0, 1.0, 0.0, -1.0], 16000);
        let values: Vec<f32> = (0..8).map(|_| source.next_sample(32000)).collect();
        let expected = [0.0, 0.5, 1.0, 0.5, 0.0, -0.5, -1.0, -1.0];
        for (actual, wanted) in values.iter().zip(expected.iter()) {
            assert!((actual - wanted).abs() < 1e-6, "{actual} != {wanted}");
        }
        assert!(source.is_finished());
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn loop_wraps_at_the_segment_end() {
        let mut source = StreamSource::new(
            WavAudio {
                sample_rate: 16000,
                samples: vec![0.0, 1.0],
            },
            0.0,
            None,
            true,
        )
        .expect("source");
        assert_eq!(source.next_sample(16000), 0.0);
        assert_eq!(source.next_sample(16000), 1.0);
        assert_eq!(source.next_sample(16000), 0.0);
        assert!(!source.is_finished());
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn start_and_duration_select_one_segment() {
        let samples: Vec<f32> = (0..30).map(|value| value as f32).collect();
        let mut source = StreamSource::new(
            WavAudio {
                sample_rate: 10,
                samples,
            },
            1.0,
            Some(1.0),
            false,
        )
        .expect("source");
        assert_eq!(source.segment_len(), 10);
        assert_eq!(source.next_sample(10), 10.0);
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn zero_duration_is_rejected() {
        let error = StreamSource::new(
            WavAudio {
                sample_rate: 10,
                samples: vec![0.0; 5],
            },
            0.0,
            Some(0.0),
            false,
        )
        .expect_err("zero duration must fail");
        assert!(error.contains("duration"), "{error}");
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn start_beyond_the_file_is_rejected() {
        let error = StreamSource::new(
            WavAudio {
                sample_rate: 10,
                samples: vec![0.0; 5],
            },
            1.0,
            None,
            false,
        )
        .expect_err("start must fail");
        assert!(error.contains("beyond"), "{error}");
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn parses_stream_options() {
        let args = [
            "stream",
            "--file",
            "sample.wav",
            "--start",
            "70.5",
            "--duration",
            "5",
            "--loop",
            "--device",
            "BlackHole 2ch",
            "--seconds",
            "90",
            "--json",
        ]
        .iter()
        .map(|value| value.to_string());
        let options = parse_from(args).expect("parse");
        assert_eq!(options.command, "stream");
        assert_eq!(options.file.as_deref(), Some("sample.wav"));
        assert!((options.start_seconds - 70.5).abs() < 1e-9);
        assert_eq!(options.duration_seconds, Some(5.0));
        assert!(options.looping);
        assert_eq!(options.device.as_deref(), Some("BlackHole 2ch"));
        assert_eq!(options.seconds, 90);
        assert!(options.json);
    }

    #[test]
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
    fn unknown_option_is_rejected() {
        let args = ["stream", "--nope"].iter().map(|value| value.to_string());
        let error = parse_from(args).expect_err("unknown option");
        assert!(error.contains("unknown argument"), "{error}");
    }
}
