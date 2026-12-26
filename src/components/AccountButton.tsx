import { Link } from 'react-router-dom';

/** Вход в личный кабинет из шапки: всегда словами, без иконки. */
export default function AccountButton() {
    return (
        <Link to="/account" className="navbar__trial-link navbar__account-link">
            Личный кабинет
        </Link>
    );
}
