export interface Disposable {
  dispose(): void;
}

export type Cleanup = () => void;

/**
 * Registro LIFO di risorse GPU, listener e observer.
 * `dispose()` è idempotente e sicuro anche se chiamato durante l'inizializzazione.
 */
export class ResourceScope {
  private readonly cleanups: Cleanup[] = [];
  private disposed = false;

  get isDisposed(): boolean {
    return this.disposed;
  }

  get size(): number {
    return this.cleanups.length;
  }

  /** Registra una risorsa con `dispose()` e la restituisce per l'uso immediato. */
  add<T extends Disposable>(resource: T): T {
    this.defer(() => {
      resource.dispose();
    });
    return resource;
  }

  /** Registra una funzione di cleanup; se lo scope è già chiuso la esegue subito. */
  defer(cleanup: Cleanup): void {
    if (this.disposed) {
      cleanup();
      return;
    }
    this.cleanups.push(cleanup);
  }

  /** Aggiunge un listener e lo rimuove allo `dispose()`. */
  listen(
    target: EventTarget,
    type: string,
    listener: EventListener,
    options?: boolean | AddEventListenerOptions,
  ): void {
    target.addEventListener(type, listener, options);
    this.defer(() => {
      target.removeEventListener(type, listener, options);
    });
  }

  /** Esegue i cleanup in ordine inverso; le chiamate successive non fanno nulla. */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (let index = this.cleanups.length - 1; index >= 0; index -= 1) {
      this.cleanups[index]?.();
    }
    this.cleanups.length = 0;
  }
}
