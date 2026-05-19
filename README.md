# Object Hunt Alarm

Static alarm website powered by a Google Teachable Machine image model.

## How It Works

1. The user sets an alarm time.
2. When the alarm rings, the app chooses one random target object:
   - Pen
   - Water Bottle
   - Lock
   - Drinking Cup
   - Watch
   - Spoon
3. The webcam opens and runs the Teachable Machine model.
4. The alarm keeps ringing until the target object is detected confidently for several frames in a row.

## Files

- `object-hunt-alarm/index.html` - page structure and script loading
- `object-hunt-alarm/style.css` - responsive app design
- `object-hunt-alarm/script.js` - alarm, webcam, audio, and Teachable Machine logic
- `object-hunt-alarm/alarm.mp3` - alarm sound

## Deployment

This is a plain HTML/CSS/JavaScript site, so it can be hosted on GitHub Pages.

The root `index.html` redirects into `object-hunt-alarm/`, so GitHub Pages can publish from the repository root.

Camera access requires HTTPS in most browsers. GitHub Pages provides HTTPS automatically.
