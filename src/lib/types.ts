export type Status = 'detected' | 'verified' | 'assigned' | 'repaired' | 'closed'
export type Source = 'camera' | 'sensor' | 'citizen'
export interface Event { t: number; text: string }
export interface Pothole {
  id: string; edge: number; d: number; fwd: boolean
  severity: number            // 1 to 10
  sources: Record<Source, number>
  conf: number                // fused confidence, 0 to 1
  status: Status; created: number; statusAt: number
  passes: number              // smooth passes since the repair was reported
  jolts: number               // jolts felt since the repair was reported
  poor?: boolean              // simulated failed patch
  reopened?: number
  photo?: string; mine?: boolean; events: Event[]
}
export type Vehicle = 'bike' | 'auto' | 'car' | 'bus' | 'ambulance'
