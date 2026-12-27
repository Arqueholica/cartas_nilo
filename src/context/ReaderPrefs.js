import { createContext, useContext } from 'react';

/**
 * ReaderPrefs — las opciones de lectura, al alcance de cualquier bloque
 *
 * La mayoría de bloques no las necesitan; las usan los que se mueven
 * (el carrusel: si pasa solo, si anima el cambio). App.jsx publica aquí
 * las preferencias de useReaderPrefs.
 */
export const ReaderPrefsContext = createContext({ animations: true, carousel: true });

export const useReaderPrefsContext = () => useContext(ReaderPrefsContext);
