import './banner.css';
import styles from './Card.module.css';

export function Banner() {
  return (
    <aside className="banner sidebar drawer">
      <button className="btn">Upgrade</button>
      <div className="card">Plan</div>
      <div className={styles.card}>Module card</div>
    </aside>
  );
}
