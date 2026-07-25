import { Grid } from '@react-three/drei'

export default function SlicerGrid() {
  return (
    <Grid
      position={[0, 0, 0]}
      infiniteGrid
      cellSize={10}
      cellThickness={0.6}
      cellColor="#34353c"
      sectionSize={50}
      sectionThickness={1.2}
      sectionColor="#4b4d58"
      fadeDistance={40}
      fadeStrength={1.5}
      followCamera={false}
    />
  )
}
