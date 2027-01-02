export interface Observerable {
    observe<T>(callback:Awaited<T>):()=>any
}