import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="max-w-md w-full text-center space-y-8 p-8">
        <div>
          <h1 className="text-5xl font-bold text-gray-900 mb-2">
            TaskFlow
          </h1>
          <p className="text-xl text-gray-600">
            Görevlerinizi kolayca yönetin
          </p>
        </div>
        
        <div className="space-y-4">
          <Link
            href="/login"
            className="block w-full py-3 px-4 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors"
          >
            Giriş Yap
          </Link>
          <Link
            href="/register"
            className="block w-full py-3 px-4 rounded-lg bg-white text-blue-600 font-medium border-2 border-blue-600 hover:bg-blue-50 transition-colors"
          >
            Kayıt Ol
          </Link>
        </div>
      </div>
    </div>
  );
}
