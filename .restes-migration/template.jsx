import '@/assets/css/Template.css';

// Remonté à chaque navigation : relance l'animation d'entrée de la page.
export default function Template({ children }) {
  return <div className="template">{children}</div>;
}
