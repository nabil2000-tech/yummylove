import { Link } from "react-router-dom";
export default function NotFound() {
  return (
    <div className="p-20 text-center">
      <h1 className="font-display text-6xl font-bold text-pink-500">404</h1>
      <p className="mt-2 text-gray-600">Page not found</p>
      <Link to="/" className="btn-pink mt-6 inline-block">
        Go home
      </Link>
    </div>
  );
}
