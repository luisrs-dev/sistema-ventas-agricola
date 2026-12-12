import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-worker-qr-scanner',
  template: `
    <dialog
      #dialog
      class="worker-qr-dialog"
      aria-labelledby="worker-qr-scanner-title"
      (close)="dismissed.emit()"
      (click)="$event.target === dialog && dialog.close()"
    >
      <section>
        <h2 id="worker-qr-scanner-title">Escanear QR</h2>
        <video
          #video
          [muted]="true"
          playsinline
          aria-label="Vista de la cámara"
          [hidden]="!cameraReady()"
        ></video>
        @if (cameraReady()) {
          <p>Apunta al código QR del trabajador.</p>
        } @else if (openingCamera()) {
          <p role="status">Abriendo cámara…</p>
        }
        @if (error(); as message) {
          <p class="message error" role="alert">{{ message }}</p>
        }
        <div class="catalog-actions">
          @if (!cameraReady() && !openingCamera()) {
            <button
              type="button"
              [disabled]="readingImage()"
              (click)="startCamera()"
            >
              Activar cámara
            </button>
          }
          <button
            type="button"
            [disabled]="readingImage()"
            (click)="imageInput.click()"
          >
            Leer imagen
          </button>
          <input
            #imageInput
            hidden
            type="file"
            accept="image/*"
            (change)="readImage(imageInput)"
          />
          <button type="button" autofocus (click)="dialog.close()">
            Cerrar
          </button>
        </div>
      </section>
    </dialog>
  `,
})
export class WorkerQrScanner implements AfterViewInit, OnDestroy {
  readonly scanned = output<string>();
  readonly dismissed = output<void>();
  protected readonly cameraReady = signal(false);
  protected readonly openingCamera = signal(false);
  protected readonly readingImage = signal(false);
  protected readonly error = signal('');
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly video =
    viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d', {
    willReadFrequently: true,
  });
  private readonly decoder = import('jsqr').then((module) => module.default);
  private stream?: MediaStream;
  private scanTimer?: ReturnType<typeof setTimeout>;
  private cameraRequest = 0;
  private destroyed = false;

  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
    queueMicrotask(() => {
      if (!this.destroyed) void this.startCamera();
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.stopCamera();
  }

  private stopCamera() {
    this.cameraRequest++;
    clearTimeout(this.scanTimer);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    if (!this.destroyed) this.video().nativeElement.srcObject = null;
    this.cameraReady.set(false);
    this.openingCamera.set(false);
  }

  protected async startCamera() {
    const video = this.video().nativeElement;
    const request = ++this.cameraRequest;
    this.error.set('');
    this.openingCamera.set(true);
    try {
      const decode = await this.decoder;
      if (request !== this.cameraRequest) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      if (request !== this.cameraRequest || !this.dialog().nativeElement.open) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      video.srcObject = stream;
      await video.play();
      if (request !== this.cameraRequest) return;
      this.cameraReady.set(true);
      const scan = () => {
        if (!this.dialog().nativeElement.open) {
          this.stopCamera();
          return;
        }
        const pixels = this.pixels(video, video.videoWidth, video.videoHeight);
        const code =
          pixels &&
          decode(pixels.data, pixels.width, pixels.height, {
            inversionAttempts: 'dontInvert',
          });
        if (code) this.finish(code.data);
        else this.scanTimer = setTimeout(scan, 150);
      };
      scan();
    } catch {
      if (request === this.cameraRequest) {
        this.stopCamera();
        this.error.set(
          'No se pudo abrir la cámara. Revisa el permiso o elige una imagen.',
        );
      }
    } finally {
      if (request === this.cameraRequest) this.openingCamera.set(false);
    }
  }

  protected async readImage(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.stopCamera();
    this.error.set('');
    this.readingImage.set(true);
    try {
      const decode = await this.decoder;
      const image = await createImageBitmap(file);
      try {
        if (this.destroyed || !this.dialog().nativeElement.open) return;
        const pixels = this.pixels(image, image.width, image.height);
        const code = pixels && decode(pixels.data, pixels.width, pixels.height);
        if (code) this.finish(code.data);
        else this.error.set('No se encontró un QR legible en la imagen.');
      } finally {
        image.close();
      }
    } catch {
      if (!this.destroyed) this.error.set('No se pudo leer la imagen.');
    } finally {
      this.readingImage.set(false);
    }
  }

  private pixels(source: CanvasImageSource, width: number, height: number) {
    if (!this.context || !width || !height) return null;
    const scale = Math.min(1, 960 / Math.max(width, height));
    this.canvas.width = Math.max(1, Math.round(width * scale));
    this.canvas.height = Math.max(1, Math.round(height * scale));
    this.context.drawImage(source, 0, 0, this.canvas.width, this.canvas.height);
    return this.context.getImageData(
      0,
      0,
      this.canvas.width,
      this.canvas.height,
    );
  }

  private finish(value: string) {
    this.stopCamera();
    this.dialog().nativeElement.close();
    this.scanned.emit(value);
  }
}
