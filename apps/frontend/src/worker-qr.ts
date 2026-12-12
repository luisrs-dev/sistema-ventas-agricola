import { Component, effect, input, signal } from '@angular/core';

const workerQrPrefix = 'controlcosecha:worker:v1:';

export function readWorkerQr(value: string) {
  if (!value.startsWith(workerQrPrefix)) return null;
  const id = value.slice(workerQrPrefix.length);
  return /^[1-9]\d{0,19}$/.test(id) && BigInt(id) <= 18_446_744_073_709_551_615n
    ? id
    : null;
}

@Component({
  selector: 'app-worker-qr',
  template: `
    <section class="worker-qr" aria-label="Código QR del trabajador">
      <h3>Código QR</h3>
      @if (image(); as qr) {
        <img
          [src]="qr.url"
          width="160"
          height="160"
          alt="Código QR del trabajador"
        />
        <div class="catalog-actions">
          <a [href]="qr.url" [download]="qr.file.name">Descargar PNG</a>
          @if (qr.canShare) {
            <button type="button" (click)="share(qr.file)">
              Compartir por WhatsApp
            </button>
          }
        </div>
        @if (!qr.canShare) {
          <p>Descarga el PNG y adjúntalo en WhatsApp.</p>
        }
      } @else if (!error()) {
        <p role="status">Generando código QR…</p>
      }
      @if (error(); as message) {
        <p role="alert">{{ message }}</p>
      }
    </section>
  `,
})
export class WorkerQr {
  readonly workerId = input.required<string>();
  protected readonly image = signal<{
    file: File;
    url: string;
    canShare: boolean;
  } | null>(null);
  protected readonly error = signal('');

  constructor() {
    effect((onCleanup) => {
      const id = this.workerId();
      let cancelled = false;
      let url: string | undefined;
      onCleanup(() => {
        cancelled = true;
        if (url) URL.revokeObjectURL(url);
      });
      this.image.set(null);
      this.error.set('');
      void this.createFile(id)
        .then((file) => {
          if (cancelled) return;
          url = URL.createObjectURL(file);
          this.image.set({
            file,
            url,
            canShare: navigator.canShare?.({ files: [file] }) === true,
          });
        })
        .catch(() => {
          if (!cancelled) this.error.set('No se pudo generar el código QR.');
        });
    });
  }

  private async createFile(id: string) {
    const { default: qr } = await import('qrcode');
    const canvas = document.createElement('canvas');
    await qr.toCanvas(canvas, workerQrPrefix + id, { width: 400, margin: 4 });
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((image) =>
        image ? resolve(image) : reject(new Error('PNG encoding failed')),
      );
    });
    return new File([blob], `trabajador-${id}.png`, { type: 'image/png' });
  }

  protected async share(file: File) {
    this.error.set('');
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this.error.set(
          'No se pudo compartir. Descarga el PNG y adjúntalo en WhatsApp.',
        );
      }
    }
  }
}
