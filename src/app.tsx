import './assets/styles/romajin.custom-app.scss'
import React from 'react'

class App extends React.Component<{}, { count: number }> {
  state = {
    count: 0,
  };

  stopConfettiTimeout: NodeJS.Timeout | null = null;

  onButtonClick = () => {
    this.setState((state) => {
      return {
        count: state.count + 1,
      }
    });
  };

  render() {
    return <>
      <div className="container">
        <div className="title">{"My Custom App!"}</div>
        <button className="button" onClick={this.onButtonClick}>{"Count up"}</button>
        <div className="counter">{this.state.count}</div>
      </div>
    </>
  }
}

export default App;
