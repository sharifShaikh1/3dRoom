# 🎮 3D Room 

An interactive 3D room built with **React Three Fiber**, showcasing procedurally generated models in a cozy gaming room environment. Navigate between models with smooth camera transitions and explore each one from any angle.

![Room Overview](screenshots/overview.png)

## ✨ Features

- **Interactive 3D Room** — A fully furnished gaming room with walls, floor, ceiling, and atmospheric lighting
- **Smooth Camera Navigation** — Click any model in the nav bar to fly to it, then orbit freely
- **7 Detailed 3D Models** — Each built procedurally or imported with React Three Fiber
- **Premium Dark-Mode UI** — Glassmorphism nav pills, info cards, and gradient text overlay
- **RGB Animations** — Color-cycling LED strips, fan animations, keyboard backlighting
- **Responsive Controls** — Orbit, zoom, and pan after the camera arrives at each model

## 🖼️ Screenshots

### Gaming Desk
Z-frame desk with carbon-fiber tabletop, red LED edge accents, and a monitor riser.

![Desk View](screenshots/desk.png)

### Gaming Monitor
Ultrawide curved display with thin bezels, a night-sky wallpaper, and taskbar details.

![Monitor View](screenshots/monitor.png)

### CPU Tower
Custom PC tower with animated LCD panel displaying temperature, three RGB cooling fans, and brushed metal finish.

![CPU View](screenshots/cpu.png)

### Mechanical Keyboard
Full-size keyboard with individually modeled keycaps, per-key labels, and RGB backlighting effects.

![Keyboard View](screenshots/keyboard.png)

### Gaming Chair
Racing-style chair with 5-prong wheeled base, 4D armrests, lumbar & neck pillows, carbon-fiber spine, and RGB accent logos.

![Chair View](screenshots/chair.png)

### Bed
Imported GLB model with automatic pillow detection, fabric shading, and detailed textures.

![Bed View](screenshots/bed.png)

## 🛠️ Tech Stack

| Technology | Purpose |
|------------|---------|
| [React](https://react.dev) | UI framework |
| [Three.js](https://threejs.org) | 3D rendering engine |
| [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) | React renderer for Three.js |
| [@react-three/drei](https://github.com/pmndrs/drei) | Useful R3F helpers (OrbitControls, Html, etc.) |
| [Vite](https://vitejs.dev) | Build tool & dev server |

## 📁 Project Structure

```
cpu-r3f/
├── public/
│   └── models/          # GLB model files
├── src/
│   ├── components/
│   │   ├── CpuModel.jsx       # Procedural CPU tower
│   │   ├── Keyboard.jsx       # Procedural mechanical keyboard
│   │   ├── DeskModel.jsx      # Z-frame gaming desk
│   │   ├── MonitorModel.jsx   # Ultrawide gaming monitor
│   │   ├── GamingChair.jsx    # Racing-style gaming chair
│   │   └── CleanBed.jsx       # GLB bed with auto-processing
│   ├── RoomScene.jsx          # Main 3D room (models + décor + lighting)
│   ├── App.jsx                # Portfolio UI overlay + scene management
│   ├── styles.css             # Dark-mode glassmorphism CSS
│   └── main.jsx               # Entry point
├── screenshots/               # README screenshots
└── index.html
```

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- npm or yarn

### Installation

```bash
# Clone the repository
git clone https://github.com/your-username/cpu-r3f.git
cd cpu-r3f

# Install dependencies
npm install

# Start the dev server
npm run dev
```

Open `http://localhost:5173` in your browser.

### Build for Production

```bash
npm run build
```

## 🎯 Controls

| Action | Input |
|--------|-------|
| **Navigate to model** | Click a nav pill (Desk, Monitor, CPU, etc.) |
| **Orbit** | Left-click drag |
| **Zoom** | Scroll wheel |
| **Pan** | Right-click drag |
| **Return to overview** | Click "Overview" pill |

## 📝 Models Overview

| Model | Type | Key Features |
|-------|------|-------------|
| **Z-Frame Desk** | Procedural | Carbon-fiber texture, Z-shaped legs, LED trim, monitor riser, mouse pad |
| **Gaming Monitor** | Procedural | Curved ultrawide, night-sky wallpaper, thin bezels, taskbar with clock |
| **CPU Tower** | Procedural | Animated LCD (temp/GPU), 3 RGB fans, brushed metal, side window |
| **Mechanical Keyboard** | Procedural | 80+ individual keycaps with labels, RGB underglow, chassis bezels |
| **Gaming Chair** | Procedural | 5-prong base, gas lift, bolsters, armrests, exoskeleton spine, pillows |
| **Bed** | Imported GLB | Auto pillow detection, fabric shading, headboard |

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<p align="center">
  Built with ❤️ using React Three Fiber
</p>
