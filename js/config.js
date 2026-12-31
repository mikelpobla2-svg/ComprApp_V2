// Compartir la casa por internet: proyecto definitivo de Firebase. No es una clave secreta: solo dice cuál es el
// proyecto, y lo protegen sus reglas. Con null en su lugar, la app es solo local: ni carga Firebase ni se conecta.
// La web de prueba y las pruebas llevan la suya: herramientas/web-de-prueba.ps1 y probar-casa.mjs.
export const firebaseConfig = {
  apiKey: 'AIzaSyAAfgSwXW48nSyueqIJHCgvlU_5huEsc70',
  authDomain: 'comprapp-compartida.firebaseapp.com',
  projectId: 'comprapp-compartida',
  storageBucket: 'comprapp-compartida.firebasestorage.app',
  messagingSenderId: '731250886483',
  appId: '1:731250886483:web:ef85206ebaae15636043a6',
};
