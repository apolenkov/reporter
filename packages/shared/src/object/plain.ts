/**
 * Structural face of a type: a homomorphic mapped copy without the nominal
 * class identity. Libraries that declare their option bags as classes
 * (`declare class ClsModuleOptions`) otherwise force raw config literals to
 * pass as class instances; routing a literal through `Plain` keeps every
 * property type-checked at its declaration while the call site receives a
 * mapped type the class-instance guard treats as data.
 */
export type Plain<T> = { [K in keyof T]: T[K] };
