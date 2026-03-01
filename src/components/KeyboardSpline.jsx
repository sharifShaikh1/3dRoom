import React from 'react'
import Keyboard from './Keyboard'

// NOTE
// This component demonstrates how you'd embed a Spline scene using the
// @splinetool/react-spline runtime. The project already lists the dependency
// in package.json, but you need a Spline scene URL (created in spline.design)
// to render a Spline-authored version of the keyboard.
//
// Behaviour:
// - If a `sceneUrl` prop is provided it will render the Spline scene.
// - If `sceneUrl` is not provided, it falls back to the existing R3F `Keyboard`.
//
// Usage examples:
// <KeyboardSpline sceneUrl="https://prod.spline.design/your-scene-id/scene.splinecode" />
// <KeyboardSpline /> // fallback to R3F keyboard

let Spline
try {
  // lazy import so bundlers that don't want to include Spline can skip it
  // at build-time if you never pass a sceneUrl.
  // eslint-disable-next-line import/no-extraneous-dependencies
  // (the dependency is already in package.json for this workspace)
  // We don't want this import to crash the app if the package isn't present
  // so wrap in try/catch and keep behavior graceful.
  // When present, Spline is the default export from @splinetool/react-spline.
  // Keep runtime lazy to keep bundle small.
  // NOTE: don't await — importing at module-level synchronously keeps things simple
  // but we guard it with try/catch in case the package isn't installed.
  // If you want a truly lazy load you can dynamically import inside the component.
  // For now this is fine since most dev setups will have the package installed.
  // eslint-disable-next-line global-require
  Spline = require('@splinetool/react-spline').default
} catch (err) {
  Spline = null
}

export default function KeyboardSpline({ sceneUrl, style, ...props }) {
  // If the user provides a Spline scene URL and the runtime is available,
  // render the Spline component. Otherwise fall back to the R3F-built keyboard.
  if (sceneUrl && Spline) {
    return (
      <div style={{ width: '100%', height: '100%', ...style }} {...props}>
        {/*
          Spline renders its own canvas into the container div.
          It expects a scene url like: https://prod.spline.design/<id>/scene.splinecode
        */}
        <Spline scene={sceneUrl} style={{ width: '100%', height: '100%' }} />
      </div>
    )
  }

  // No Spline scene requested (or package missing) — render the original component
  // This keeps the behaviour identical and provides a good developer fallback.
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', ...style }} {...props}>
      {/* Helpful hint for users while testing locally */}
      {!sceneUrl && (
        <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 9000, background: 'rgba(255,255,255,0.9)', padding: 6, borderRadius: 4, fontSize: 12 }}>
          Spline scene not provided — showing R3F keyboard fallback
        </div>
      )}
      <Keyboard />
    </div>
  )
}
