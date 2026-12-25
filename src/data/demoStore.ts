import type { Snapshot } from '../domain/types'
import { DeviceStore } from './deviceStore'
import { sampleData } from './sample'

/** For showing the app to someone: opens on invented people and forgets every change on reload. */
export class DemoStore extends DeviceStore {
  override readonly kind = 'demo'
  private data = sampleData()

  override async load(): Promise<Snapshot> {
    return this.data
  }
  protected override write(data: Snapshot) {
    this.data = data
  }
}
